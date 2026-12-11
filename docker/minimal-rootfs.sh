#!/bin/sh
set -eu
mkdir -p /rootfs/usr/bin /rootfs/etc/ssl/certs /rootfs/app /rootfs/tmp /rootfs/data/images /rootfs/data/pdf
: > /tmp/runtime-package-owners
copy_file() {
  mkdir -p "/rootfs$(dirname "$1")"
  cp -L "$1" "/rootfs$1"
  apk info --who-owns "$1" 2>/dev/null | sed 's/.* is owned by //' >> /tmp/runtime-package-owners || true
}
for executable in "$@"; do
  copy_file "$executable"
  for library in $(ldd "$executable" 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i ~ /^\//) print $i}'); do
    copy_file "$library"
  done
done
# No copiar la CLI SQLite ni una shell: CVE-2026-119586 afecta .recover de sqlite3,
# no a libsqlite3. Esta comprobacion respalda la excepcion limitada de Grype.
test ! -e /rootfs/usr/bin/sqlite3
test ! -e /rootfs/usr/bin/sqlite
test ! -e /rootfs/bin/sh
copy_file /etc/ssl/certs/ca-certificates.crt
ln -s certs/ca-certificates.crt /rootfs/etc/ssl/cert.pem
if [ -d /usr/share/icu ]; then
  mkdir -p /rootfs/usr/share
  cp -a /usr/share/icu /rootfs/usr/share/
fi
# Conservar identificacion y metadatos de los paquetes realmente incluidos:
# permite escanear CVE aunque la imagen no contenga apk ni una shell.
cp /etc/alpine-release /rootfs/etc/alpine-release
cp /etc/os-release /rootfs/etc/os-release
mkdir -p /rootfs/lib/apk/db
awk 'BEGIN {RS=""; FS="\n"}
  FILENAME==ARGV[1] {n=split($0,a,"\n"); for(i=1;i<=n;i++) owners[a[i]]=1; next}
  {p="";v=""; for(i=1;i<=NF;i++){if($i~/^P:/)p=substr($i,3);if($i~/^V:/)v=substr($i,3)}
   if(owners[p "-" v] || p=="icu-data-en" || p=="ca-certificates" || p=="ca-certificates-bundle") print $0 "\n"}
' /tmp/runtime-package-owners /lib/apk/db/installed > /rootfs/lib/apk/db/installed
printf 'node:x:1000:1000:Node runtime:/nonexistent:/sbin/nologin\nnginx:x:101:101:Nginx:/nonexistent:/sbin/nologin\n' > /rootfs/etc/passwd
printf 'node:x:1000:\nnginx:x:101:\n' > /rootfs/etc/group
chmod 1777 /rootfs/tmp
chown -R 1000:1000 /rootfs/data
