async function sendPushplusAlert(token, title, content) {
  if (!token) {
    throw new Error("PushPlus token 未配置");
  }

  const response = await fetch("https://www.pushplus.plus/send", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      token,
      title,
      content,
      template: "markdown"
    })
  });

  if (!response.ok) {
    throw new Error(`PushPlus 请求失败，HTTP ${response.status}`);
  }

  const payload = await response.json();
  if (payload.code !== 200) {
    throw new Error(payload.msg || "PushPlus 返回失败");
  }

  return payload;
}

module.exports = {
  sendPushplusAlert
};
