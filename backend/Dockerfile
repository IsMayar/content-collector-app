# Release builds must supply digest-pinned Java 21 images (see deployment runbook).
ARG BUILD_IMAGE=eclipse-temurin:21-jdk
ARG RUNTIME_IMAGE=eclipse-temurin:21-jre
FROM ${BUILD_IMAGE} AS build
WORKDIR /build
COPY .mvn/ .mvn/
COPY pom.xml ./
COPY docker/install-maven.sh /tmp/install-maven.sh
RUN sh /tmp/install-maven.sh && rm /tmp/install-maven.sh
ENV PATH="/opt/apache-maven/bin:${PATH}"
RUN mvn --batch-mode --no-transfer-progress dependency:go-offline
COPY src/ src/
RUN mvn --batch-mode --no-transfer-progress -DskipTests package && \
    test -f target/collector-0.0.1-SNAPSHOT.jar
FROM ${RUNTIME_IMAGE}
WORKDIR /app
COPY --from=build --chown=10001:10001 /build/target/collector-0.0.1-SNAPSHOT.jar /app/collector.jar
USER 10001:10001
ENV SERVER_PORT=8080
EXPOSE 8080
ENTRYPOINT ["java","-jar","/app/collector.jar"]
