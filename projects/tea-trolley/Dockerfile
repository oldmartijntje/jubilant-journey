# syntax=docker/dockerfile:1
# The Museum Tea Trolley, in a box. Two stages: brew in golang, serve from scratch.

ARG GO_VERSION=1.25

# ---- stage 1: the kitchen ------------------------------------------------
FROM golang:${GO_VERSION}-alpine AS build
WORKDIR /src
# stdlib only, so there is nothing to download; never fetch a toolchain
ENV CGO_ENABLED=0 GOTOOLCHAIN=local
COPY go.mod ./
COPY *.go ./
RUN go test ./... && \
    go build -trimpath -ldflags="-s -w" -o /out/tea-trolley .

# ---- stage 2: the trolley -------------------------------------------------
FROM scratch
# tzdata is embedded in the binary (time/tzdata), so TZ=Europe/... works here
COPY --from=build /out/tea-trolley /tea-trolley
# nobody:nogroup, a.k.a. the Polite Ghost (non-root)
USER 65534:65534
ENV PORT=7434
EXPOSE 7434
# no curl in scratch, so the trolley checks its own pulse
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD ["/tea-trolley", "-healthcheck"]
ENTRYPOINT ["/tea-trolley"]
