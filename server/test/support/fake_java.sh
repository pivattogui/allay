#!/bin/sh
# Fake Minecraft server for runtime tests.
# Env contract:
#   FAKE_BEHAVIOR=ok           run until SIGTERM (exit 0 on TERM)
#   FAKE_BEHAVIOR=early-crash  print an error to stdout and exit 1 immediately
#   FAKE_BEHAVIOR=ignore-term  ignore SIGTERM (forces the SIGKILL path)
#   FAKE_BEHAVIOR=chatty       like ok, but prints a stdout line every 0.1s
#   FAKE_CRASH_FILE=<path>     (optional, any behavior) exit 1 as soon as the
#                              file exists — lets tests trigger a crash
#                              deterministically AFTER reaching running.
# Writes "Done"-style lines to logs/latest.log like the real server.

if [ "$1" = "-version" ]; then
  echo 'openjdk version "21.0.1"' >&2
  exit 0
fi

# Install the TERM handling before running any external command. A shell
# killed by an untrapped TERM leaves its foreground child (mkdir) running, and
# that orphan can recreate logs/ while a test is already deleting the server
# directory. With the trap set, the shell finishes the child before exiting.
case "$FAKE_BEHAVIOR" in
  ignore-term)
    trap '' TERM
    ;;
  *)
    trap 'exit 0' TERM
    ;;
esac

mkdir -p logs

if [ "$FAKE_BEHAVIOR" = "early-crash" ]; then
  echo "Error occurred during initialization of VM"
  echo "Could not reserve enough space for object heap"
  exit 1
fi

echo "[12:00:00 INFO]: Starting minecraft server" >> logs/latest.log
echo "[12:00:01 INFO]: Done (1.0s)! For help, type \"help\"" >> logs/latest.log

while true; do
  if [ -n "$FAKE_CRASH_FILE" ] && [ -e "$FAKE_CRASH_FILE" ]; then
    exit 1
  fi
  if [ "$FAKE_BEHAVIOR" = "chatty" ]; then
    echo "Preparing spawn area: 50%"
  fi
  sleep 0.1
done
