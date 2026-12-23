# A throwaway Redis for staging that answers like Upstash, so staging never touches the live database.
# It keeps nothing when it restarts. Never use it for production.
FROM hiett/serverless-redis-http:0.0.10@sha256:65128347949bca511e448fd7238780d624573d74c22b79155a7563db19e9b678
RUN apk add --no-cache redis
COPY start.sh /start.sh
ENV SRH_MODE=env SRH_CONNECTION_STRING=redis://127.0.0.1:6379 SRH_PORT=10000
EXPOSE 10000
CMD ["sh", "/start.sh"]
