# Deployment

1. Run a [co-signing service](https://github.com/BlockstreamResearch/simplicity-unchained/blob/master/service/README.md), version 0.2, on Bitcoin Testnet4 and Liquid Testnet. Only this app's server has to reach it.

2. Build the image with the service's URL, and run it:

   ```bash
   docker build -t simplicity-unchained-web-demo \
     --build-arg NEXT_PUBLIC_SIMPLICITY_SERVICE_URL=http://service:30431 .
   docker run --rm -p 3000:3000 simplicity-unchained-web-demo
   ```

   `NEXT_PUBLIC_GOOGLE_ANALYTICS_ID` is an optional second build argument.

The current deployment is at [simplicity-unchained-web-demo.ivanlele.com](https://simplicity-unchained-web-demo.ivanlele.com/).
