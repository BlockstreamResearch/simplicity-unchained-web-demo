# Deployment

1. Create `service.toml` as in the [README](README.md#run), and back it up. It holds the service's private key. On Linux, only let the container's user read it:

   ```bash
   sudo chown 1000 service.toml
   sudo chmod 400 service.toml
   ```

2. Run the co-signing service from its published image. Only this app's server has to reach it, so it needs no public port:

   ```bash
   docker network create unchained
   docker run -d --name service --network unchained --restart unless-stopped \
     --platform linux/amd64 \
     --mount type=bind,src="$PWD/service.toml",dst=/app/config.toml,readonly \
     ghcr.io/blockstreamresearch/simplicity-unchained:v0.2.0
   ```

3. Build this app's image with the service's URL, and run it:

   ```bash
   docker build -t simplicity-unchained-web-demo \
     --build-arg NEXT_PUBLIC_SIMPLICITY_SERVICE_URL=http://service:30431 .
   docker run -d --name web-demo --network unchained --restart unless-stopped \
     -p 3000:3000 simplicity-unchained-web-demo
   ```

   `NEXT_PUBLIC_GOOGLE_ANALYTICS_ID` is an optional second build argument.

The current deployment is at [simplicity-unchained-web-demo.ivanlele.com](https://simplicity-unchained-web-demo.ivanlele.com/).
