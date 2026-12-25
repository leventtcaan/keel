#!/usr/bin/env bash
# SSH by key only, never as root (K-901, ADR-065) — run on the Mac after provision.sh:  deploy/harden-ssh.sh [host]
# It first logs in as keel with a key and checks sudo; only then are root and passwords closed. The file sorts before
# cloud-init's 50-cloud-init.conf, which turns passwords on: sshd takes the first value it reads.
# Thousands of strangers try every day (K-1575): only the two users with a key may ask, three times, within 30 seconds. No
# fail2ban: with passwords closed there is nothing to guess, and it would keep a list of addresses.
set -euo pipefail
host=${1:-keel-vps}
address=$(ssh -G "$host" | awk '$1 == "hostname" {print $2}')
# One session stays open across the change: it can put the old settings back when a new login is refused.
door=$(mktemp -d)/door
ssh -o BatchMode=yes -o ControlMaster=yes -o ControlPath="$door" -o ControlPersist=yes -o User=keel "$address" 'sudo -n true' \
  || { echo "keel cannot log in with a key and sudo: nothing changed" >&2; exit 1; }
through() { ssh -o BatchMode=yes -o ControlPath="$door" -o User=keel "$address" "$@"; }
trap 'ssh -o ControlPath="$door" -O exit "$address" 2>/dev/null || true' EXIT
through 'sudo touch /etc/ssh/sshd_config.d/10-keel.conf && sudo cp /etc/ssh/sshd_config.d/10-keel.conf /etc/ssh/10-keel.conf.before
sudo tee /etc/ssh/sshd_config.d/10-keel.conf >/dev/null <<CONF
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
AllowUsers keel keel-backup
MaxAuthTries 3
LoginGraceTime 30
X11Forwarding no
CONF
sudo sshd -t && sudo systemctl restart ssh'
if ! ssh -o BatchMode=yes -o ControlPath=none -o User=keel "$address" 'sudo -n true'; then
  through 'sudo mv /etc/ssh/10-keel.conf.before /etc/ssh/sshd_config.d/10-keel.conf && sudo systemctl restart ssh'
  echo "keel could not log in with the new settings (more than three keys offered?): the old ones are back" >&2
  exit 1
fi
through 'sudo rm -f /etc/ssh/10-keel.conf.before'
echo "hardened. Set User keel for $host in ~/.ssh/config."
