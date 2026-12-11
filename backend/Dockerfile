# Release builds must supply digest-pinned Java 21 images (see deployment runbook).
ARG BUILD_IMAGE=eclipse-temurin:21-jdk
ARG RUNTIME_IMAGE=eclipse-temurin:21-jre
# Only copy the official, digest-pinned Maven installation; do not use its runtime or entrypoint.
FROM maven:3.9.16-eclipse-temurin-21@sha256:99e61abcff91a9b1333463bd8451fb18495d6eba9250ac66a338b518f8278320 AS maven_distribution
FROM ${BUILD_IMAGE} AS build
WORKDIR /build
COPY --from=maven_distribution /usr/share/maven /usr/share/maven
COPY .mvn/ .mvn/
COPY pom.xml ./
# Fail if the wrapper's pinned version changes without a matching Maven image update.
RUN expected="$(sed -n 's|^distributionUrl=.*/apache-maven-\(.*\)-bin.zip$|\1|p' .mvn/wrapper/maven-wrapper.properties)" && \
    test -n "$expected" && \
    /usr/share/maven/bin/mvn --version | grep -F "Apache Maven $expected " && \
    /usr/share/maven/bin/mvn --batch-mode --no-transfer-progress dependency:go-offline
COPY src/ src/
RUN /usr/share/maven/bin/mvn --batch-mode --no-transfer-progress -DskipTests package && \
    test -f target/collector-0.0.1-SNAPSHOT.jar
FROM ${RUNTIME_IMAGE}
WORKDIR /app
COPY --from=build --chown=10001:10001 /build/target/collector-0.0.1-SNAPSHOT.jar /app/collector.jar
USER 10001:10001
ENV SERVER_PORT=8080
EXPOSE 8080
ENTRYPOINT ["java","-jar","/app/collector.jar"]
