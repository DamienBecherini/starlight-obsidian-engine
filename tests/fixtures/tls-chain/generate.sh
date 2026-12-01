#!/usr/bin/env sh
# Regenerates the test certificates used by tests/tls-chain.test.mjs (OpenSSL 3). Run from this folder:
#
#   sh generate.sh
#
# Throwaway test PKI: EC P-256 keys, 100-year validity, names under the reserved `.test` domain.
# Only leaf.key is kept (the local TLS server of the end-to-end test needs it); the CA keys are deleted.
#
# The chain mirrors a Let's Encrypt chain whose root is newer than the trust store:
#
#   root.pem          "Test Root", self-signed: the root the trust store knows (like ISRG Root X1).
#   root-y-cross.pem  "Test Root Y" cross-signed by "Test Root" (like Root YR cross-signed by ISRG Root X1);
#                     "Test Root Y" itself is in no trust store.
#   intermediate.pem  "Test Intermediate", issued by "Test Root Y" (like YR1);
#                     AIA CA Issuers -> http://ca.example.test/root-y.der
#   leaf.pem          CN=localhost (SAN localhost, 127.0.0.1), issued by "Test Intermediate";
#                     AIA CA Issuers -> http://ca.example.test/intermediate.der
#   leaf-no-aia.pem   the same leaf without the AIA extension.
#   impostor.pem      another "Test Intermediate" (other key, issued by "Test Root"): it did not sign the leaf;
#                     AIA CA Issuers -> http://ca.example.test/root.der
set -eu

# Git Bash on Windows rewrites arguments starting with "/" (the -subj names) into paths.
export MSYS_NO_PATHCONV=1

# Scratch folder next to the outputs: a relative path, which openssl reads as is (a /tmp path would
# no longer be converted to a Windows path).
work=$(mktemp -d ./.work.XXXXXX)
trap 'rm -rf "$work"' EXIT
days=36500

cat > "$work/req.cnf" <<'EOF'
[req]
distinguished_name = dn
prompt = no
[dn]
EOF

cat > "$work/ext.cnf" <<'EOF'
[root]
basicConstraints = critical,CA:TRUE
keyUsage = critical,keyCertSign,cRLSign
subjectKeyIdentifier = hash
[cross]
basicConstraints = critical,CA:TRUE
keyUsage = critical,keyCertSign,cRLSign
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid
[intermediate]
basicConstraints = critical,CA:TRUE,pathlen:0
keyUsage = critical,digitalSignature,keyCertSign,cRLSign
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid
authorityInfoAccess = caIssuers;URI:http://ca.example.test/root-y.der
[impostor]
basicConstraints = critical,CA:TRUE,pathlen:0
keyUsage = critical,digitalSignature,keyCertSign,cRLSign
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid
authorityInfoAccess = caIssuers;URI:http://ca.example.test/root.der
[leaf]
basicConstraints = critical,CA:FALSE
keyUsage = critical,digitalSignature
extendedKeyUsage = serverAuth
subjectAltName = DNS:localhost,IP:127.0.0.1
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid
authorityInfoAccess = caIssuers;URI:http://ca.example.test/intermediate.der
[leaf_no_aia]
basicConstraints = critical,CA:FALSE
keyUsage = critical,digitalSignature
extendedKeyUsage = serverAuth
subjectAltName = DNS:localhost,IP:127.0.0.1
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid
EOF

key() { openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out "$1"; }
csr() { openssl req -new -config "$work/req.cnf" -key "$1" -subj "$2" -out "$3"; }
# sign <csr> <issuer cert> <issuer key> <extension section> <out>
sign() {
    openssl x509 -req -in "$1" -CA "$2" -CAkey "$3" -CAserial "$work/serial" -CAcreateserial \
        -days "$days" -sha256 -extfile "$work/ext.cnf" -extensions "$4" -out "$5"
}

key "$work/root.key"
csr "$work/root.key" "/CN=Test Root/O=Engine Tests" "$work/root.csr"
openssl x509 -req -in "$work/root.csr" -key "$work/root.key" -days "$days" -sha256 \
    -extfile "$work/ext.cnf" -extensions root -out root.pem

key "$work/root-y.key"
csr "$work/root-y.key" "/CN=Test Root Y/O=Engine Tests" "$work/root-y.csr"
sign "$work/root-y.csr" root.pem "$work/root.key" cross root-y-cross.pem

key "$work/intermediate.key"
csr "$work/intermediate.key" "/CN=Test Intermediate/O=Engine Tests" "$work/intermediate.csr"
sign "$work/intermediate.csr" root-y-cross.pem "$work/root-y.key" intermediate intermediate.pem

key "$work/impostor.key"
csr "$work/impostor.key" "/CN=Test Intermediate/O=Engine Tests" "$work/impostor.csr"
sign "$work/impostor.csr" root.pem "$work/root.key" impostor impostor.pem

key leaf.key
csr leaf.key "/CN=localhost" "$work/leaf.csr"
sign "$work/leaf.csr" intermediate.pem "$work/intermediate.key" leaf leaf.pem
sign "$work/leaf.csr" intermediate.pem "$work/intermediate.key" leaf_no_aia leaf-no-aia.pem
