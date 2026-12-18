# Túnel de tela do caixa (screen-relay)

Relay WebSocket em `127.0.0.1:3300`, exposto pelo nginx em
`wss://mutpdv.com.br/screen-relay`. O aplicativo Windows do operador
conecta como `role=operator` assim que faz login; o administrador conecta
como `role=viewer&operator=<id>` (ou `role=presence` para saber quais
aplicativos estão conectados). Autenticação pela primeira mensagem
`{type:"auth", token}`; o relay confirma usuário/empresa no serviço de
contas e só aceita espectador proprietário/gerente/fiscal da mesma
empresa. O administrador pode gravar a tela de um operador por tempo
indeterminado (até parar ou o aplicativo fechar): os quadros viram MP4
(via ffmpeg) em `/var/lib/mutpdv/recordings/<empresa>/`, listados/baixados
por `GET /screen-recordings` (nginx → relay `/recordings`, só admin da
empresa) e apagados automaticamente após 5 dias.

## Instalação na VPS

```bash
mkdir -p /opt/mutpdv/screen-relay
cp relay.mjs /opt/mutpdv/screen-relay/
cd /opt/mutpdv/screen-relay && npm init -y && npm install ws
cat > /etc/systemd/system/mutpdv-screen.service <<'UNIT'
[Unit]
Description=MutPDV Screen Relay
After=network.target

[Service]
EnvironmentFile=/etc/mutpdv/web.env
Environment=SCREEN_RELAY_PORT=3300
ExecStart=/usr/local/bin/node /opt/mutpdv/screen-relay/relay.mjs
Restart=always
RestartSec=3
User=www-data
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=/var/lib/mutpdv/recordings

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload && systemctl enable --now mutpdv-screen
```

Nginx (bloco HTTPS do mutpdv.com.br), antes do `location /`:

```nginx
location = /screen-relay { proxy_pass http://127.0.0.1:3300; proxy_http_version 1.1; proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection "upgrade"; proxy_set_header Host $host; proxy_read_timeout 3600s; proxy_send_timeout 3600s; access_log off; }
location = /screen-recordings { proxy_pass http://127.0.0.1:3300/recordings; proxy_set_header Host $host; proxy_read_timeout 300s; access_log off; }
location ^~ /screen-recordings/ { proxy_pass http://127.0.0.1:3300/recordings/; proxy_set_header Host $host; proxy_read_timeout 300s; access_log off; }
```

Depois `nginx -t && systemctl reload nginx`.
