using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Threading;
using System.Windows.Forms;

namespace AShareMonitorLauncher
{
    internal static class MonitorLauncher
    {
        private const string BaseUrl = "http://127.0.0.1:3030";

        [STAThread]
        private static void Main()
        {
            try
            {
                var baseDirectory = AppDomain.CurrentDomain.BaseDirectory;
                var serverScriptPath = Path.Combine(baseDirectory, "src", "server.js");

                if (!File.Exists(serverScriptPath))
                {
                    MessageBox.Show(
                        "没有找到 src\\server.js，请把启动器放在项目根目录再运行。",
                        "A 股监控启动器",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error
                    );
                    return;
                }

                if (!IsServerReady())
                {
                    StartNodeServer(baseDirectory);
                    WaitForServerReady(TimeSpan.FromSeconds(10));
                }

                if (!IsServerReady())
                {
                    MessageBox.Show(
                        "服务启动失败。请确认已安装 Node.js，并检查项目目录下的 .env 配置。",
                        "A 股监控启动器",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error
                    );
                    return;
                }

                Process.Start(new ProcessStartInfo
                {
                    FileName = BaseUrl,
                    UseShellExecute = true
                });
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "启动时发生错误：\n" + ex.Message,
                    "A 股监控启动器",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error
                );
            }
        }

        private static void StartNodeServer(string workingDirectory)
        {
            try
            {
                var startInfo = new ProcessStartInfo
                {
                    FileName = "node",
                    Arguments = "src\\server.js",
                    WorkingDirectory = workingDirectory,
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    WindowStyle = ProcessWindowStyle.Hidden
                };

                Process.Start(startInfo);
            }
            catch (Exception ex)
            {
                throw new InvalidOperationException(
                    "无法启动 Node.js 进程，请确认已经安装 Node.js 并加入 PATH。\n" + ex.Message
                );
            }
        }

        private static bool IsServerReady()
        {
            try
            {
                var request = (HttpWebRequest)WebRequest.Create(BaseUrl + "/api/status");
                request.Method = "GET";
                request.Timeout = 1500;
                request.ReadWriteTimeout = 1500;

                using (var response = (HttpWebResponse)request.GetResponse())
                {
                    return response.StatusCode == HttpStatusCode.OK;
                }
            }
            catch
            {
                return false;
            }
        }

        private static void WaitForServerReady(TimeSpan timeout)
        {
            var deadline = DateTime.UtcNow.Add(timeout);

            while (DateTime.UtcNow < deadline)
            {
                if (IsServerReady())
                {
                    return;
                }

                Thread.Sleep(500);
            }
        }
    }
}
