# Release builds must supply digest-pinned Java 21 images (see deployment runbook).
ARG BUILD_IMAGE=eclipse-temurin:21-jdk
ARG RUNTIME_IMAGE=eclipse-temurin:21-jre
# Default is an empty dependency seed. CI may supply a same-repository Maven cache
# through the explicit named context; only the final application JAR reaches runtime.
FROM ${BUILD_IMAGE} AS maven-cache
RUN mkdir -p /repository
FROM ${BUILD_IMAGE} AS build
ARG MAVEN_OFFLINE=false
COPY --from=maven-cache /repository/ /root/.m2/repository/
WORKDIR /build
COPY .mvn/ .mvn/
COPY pom.xml ./
COPY docker/install-maven.sh /tmp/install-maven.sh
RUN sh /tmp/install-maven.sh && rm /tmp/install-maven.sh
ENV PATH="/opt/apache-maven/bin:${PATH}"
RUN case "$MAVEN_OFFLINE" in \
      true) ;; \
      false) mvn --batch-mode --no-transfer-progress --strict-checksums dependency:go-offline ;; \
      *) exit 2 ;; \
    esac
COPY src/ src/
RUN set -eu; \
    set --; \
    if [ "$MAVEN_OFFLINE" = true ]; then \
      set -- --offline --settings .mvn/ci-cache-settings.xml --global-settings .mvn/ci-cache-settings.xml; \
    fi; \
    mvn "$@" --batch-mode --no-transfer-progress --strict-checksums -DskipTests package && \
    test -f target/collector-0.0.1-SNAPSHOT.jar
FROM ${RUNTIME_IMAGE}
# OpenSSH client only; no SSH daemon or Docker socket in the app image.
RUN apt-get update && apt-get install -y --no-install-recommends openssh-client \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 10001 asanshare \
    && useradd --uid 10001 --gid 10001 --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin asanshare
WORKDIR /app
COPY --from=build --chown=10001:10001 /build/target/collector-0.0.1-SNAPSHOT.jar /app/collector.jar
USER 10001:10001
ENV SERVER_PORT=8080
EXPOSE 8080
ENTRYPOINT ["java","-jar","/app/collector.jar"]
