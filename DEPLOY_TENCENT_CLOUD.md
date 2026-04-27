# 腾讯云部署说明

推荐部署方式：

- 服务器系统：Ubuntu 22.04 或 Debian 12
- 运行方式：`Node.js + systemd + Nginx`
- 对外端口：只开放 `80/443`
- 应用监听：`127.0.0.1:3030`
- 页面保护：开启 `.env` 里的 `BASIC_AUTH_USER` 和 `BASIC_AUTH_PASS`

## 1. 上传项目

把整个项目目录上传到服务器，例如：

```bash
/opt/a-share-monitor
```

## 2. 安装 Node.js

确认服务器上有 Node 20：

```bash
node -v
npm -v
```

## 3. 配置环境变量

编辑：

```bash
/opt/a-share-monitor/.env
```

建议至少配置：

```env
HOST=127.0.0.1
PORT=3030
PUSHPLUS_TOKEN=your_token
BASIC_AUTH_USER=admin
BASIC_AUTH_PASS=change_this_password
```

## 4. 先手动跑通

```bash
cd /opt/a-share-monitor
node src/server.js
```

本机验证：

```bash
curl http://127.0.0.1:3030/api/status
```

## 5. 配置 systemd

复制模板：

```bash
sudo cp /opt/a-share-monitor/deploy/a-share-monitor.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now a-share-monitor
sudo systemctl status a-share-monitor
```

## 6. 配置 Nginx

复制模板：

```bash
sudo cp /opt/a-share-monitor/deploy/nginx-a-share-monitor.conf /etc/nginx/conf.d/a-share-monitor.conf
```

把 `server_name your-domain-or-ip;` 改成你的域名或公网 IP。

检查并重载：

```bash
sudo nginx -t
sudo systemctl reload nginx
```

## 7. 腾讯云安全组

放行：

- `22`：SSH
- `80`：HTTP
- `443`：HTTPS

不要对公网开放 `3030`。

## 8. 风险提醒

- 这个项目当前使用免费网页行情源，云服务器 IP 可能比家宽 IP 更容易触发行情源限制。
- 如果你发现服务器上抓行情不稳定，建议后续改成更稳定的正式行情接口。
- 如果你没有域名，可以先用公网 IP 配置 HTTP 跑起来；如果要长期用，建议加域名和 HTTPS。
