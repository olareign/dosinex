# A throwaway Redis for staging that answers like Upstash, so staging never touches the live database.
# It keeps nothing when it restarts. Never use it for production.
FROM hiett/serverless-redis-http:0.0.10@sha256:65128347949bca511e448fd7238780d624573d74c22b79155a7563db19e9b678
RUN apk add --no-cache redis perl
# Upstash's rate limiter marks its scripts "allow-key-locking", which only Upstash's servers know. Give that name to a flag
# that does nothing outside a cluster, then prove a marked script runs, so a Redis that differs fails this build.
RUN perl -pi -e 's/allow-cross-slot-keys/allow-key-locking\0\0\0\0/g' "$(readlink -f "$(command -v redis-server)")" \
  && redis-server --port 6390 --save "" --daemonize yes && sleep 1 \
  && printf '#!lua flags=allow-key-locking\nreturn 7' | redis-cli -p 6390 -x script load | grep -Eq '^[0-9a-f]{40}$' \
  && redis-cli -p 6390 shutdown nosave
COPY start.sh /start.sh
ENV SRH_MODE=env SRH_CONNECTION_STRING=redis://127.0.0.1:6379 SRH_PORT=10000
EXPOSE 10000
CMD ["sh", "/start.sh"]
