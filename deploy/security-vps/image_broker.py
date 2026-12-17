#!/usr/bin/python3
"""Fixed-operation local Docker broker. No caller-selected Docker arguments."""
import io
import re
import signal
import subprocess
import sys
import tempfile
from pathlib import Path

MAX_INPUT = 50 * 1024 * 1024
MAX_OUTPUT = 32 * 1024 * 1024
MAGIC = b"ASANSHARE_IMAGE_V1\n"
IMAGE_FILE = Path("/etc/asanshare/image-worker-id")
DOCKER = "/usr/bin/docker"
NAME = "asanshare-image-job"
WORKER = """set -eu
cat > /work/source
/usr/local/bin/process-image
a=$(wc -c < /work/working.png)
b=$(wc -c < /work/thumbnail.png)
printf 'ASANSHARE_IMAGE_V1\\n%s\\n%s\\n' "$a" "$b"
cat /work/working.png /work/thumbnail.png
"""


def command(image):
    if not re.fullmatch(r"sha256:[0-9a-f]{64}", image):
        raise ValueError("image identity")
    return [DOCKER, "run", "--rm", "--name", NAME, "--pull=never", "-i",
            "--network", "none", "--memory", "512m", "--memory-swap", "512m",
            "--cpus", "1", "--pids-limit", "32", "--read-only", "--cap-drop", "ALL",
            "--security-opt", "no-new-privileges", "--user", "65534:65534",
            "--log-driver", "none",
            "--tmpfs", "/tmp:rw,noexec,nosuid,nodev,size=64m",
            "--tmpfs", "/work:rw,noexec,nosuid,nodev,size=100m,uid=65534,gid=65534,mode=0700",
            "--entrypoint", "/bin/sh", image, "-c", WORKER]


def validate_frame(data):
    if len(data) > MAX_OUTPUT + 128:
        raise ValueError("oversize reply")
    stream = io.BytesIO(data)
    if stream.readline(64) != MAGIC:
        raise ValueError("magic")
    lengths = []
    for _ in range(2):
        line = stream.readline(16)
        if not re.fullmatch(rb"[1-9][0-9]{0,8}\n", line):
            raise ValueError("length")
        lengths.append(int(line))
    if sum(lengths) > MAX_OUTPUT or len(data) - stream.tell() != sum(lengths):
        raise ValueError("frame length")


def copy_input(source, target):
    total = 0
    while block := source.read(8192):
        total += len(block)
        if total > MAX_INPUT:
            raise ValueError("input limit")
        target.write(block)
    if not total:
        raise ValueError("empty input")
    target.seek(0)


def deadline(_signum, _frame):
    raise TimeoutError("deadline")


def run(source, image):
    # Anonymous temporary file in the service's private tmpfs.
    # No caller filename or host bind mount is ever passed to Docker.
    with tempfile.TemporaryFile(dir="/tmp") as data:
        copy_input(source, data)
        child = subprocess.Popen(command(image), stdin=data, stdout=subprocess.PIPE,
                                 stderr=subprocess.DEVNULL)
        try:
            result = child.stdout.read(MAX_OUTPUT + 129)
            if len(result) > MAX_OUTPUT + 128 or child.wait(timeout=5) != 0:
                raise ValueError("worker failed")
            validate_frame(result)
            return result
        finally:
            if child.poll() is None:
                child.kill()
                child.wait(timeout=5)
                subprocess.run([DOCKER, "rm", "-f", NAME], stdout=subprocess.DEVNULL,
                               stderr=subprocess.DEVNULL, timeout=10, check=False)
            child.stdout.close()


def main():
    signal.signal(signal.SIGALRM, deadline)
    signal.alarm(100)
    try:
        image = IMAGE_FILE.read_text(encoding="ascii").strip()
        result = run(sys.stdin.buffer, image)
        sys.stdout.buffer.write(result)
        sys.stdout.buffer.flush()
        return 0
    except (OSError, ValueError, subprocess.SubprocessError):
        print("IMAGE_UNAVAILABLE", file=sys.stderr)
        return 2
    finally:
        signal.alarm(0)


if __name__ == "__main__":
    sys.exit(main())
