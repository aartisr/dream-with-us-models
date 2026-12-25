# Reproducible local container for building & validating OpenVSP 3.57.1 models
# Pass OPENVSP_URL from https://openvsp.org/zips/current/linux/ when building:
#   docker build --build-arg OPENVSP_URL=<ubuntu-24.04-zip-url> -t dwu-openvsp .
FROM ubuntu:24.04

ARG DEBIAN_FRONTEND=noninteractive
ARG OPENVSP_URL=""

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 python3-pip curl unzip ca-certificates xvfb libgl1 libglu1-mesa \
    libx11-6 libxext6 libgomp1 && rm -rf /var/lib/apt/lists/*

RUN if [ -n "$OPENVSP_URL" ]; then \
      mkdir -p /opt/openvsp && \
      curl -fsSL "$OPENVSP_URL" -o /tmp/openvsp.zip && \
      unzip -q /tmp/openvsp.zip -d /opt/openvsp && \
      rm /tmp/openvsp.zip && \
      ln -sf $(find /opt/openvsp -name vspscript -type f | head -n1) /usr/local/bin/vspscript && \
      ln -sf $(find /opt/openvsp -name vspaero -type f | head -n1) /usr/local/bin/vspaero; \
    else \
      echo "Built without OpenVSP binary — pass --build-arg OPENVSP_URL=... to include OpenVSP 3.57.1"; \
    fi

WORKDIR /workspace
CMD ["bash", "-c", "python3 scripts/validate_configs.py && python3 scripts/export_aero_bundle.py"]
