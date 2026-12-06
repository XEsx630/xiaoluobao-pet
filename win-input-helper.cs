using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Automation;
using System.Windows.Forms;

namespace XiaoLuoBaoHelper
{
    internal static class Program
    {
        private const int WH_KEYBOARD_LL = 13;
        private const int WH_MOUSE_LL = 14;

        private const int WM_QUIT = 0x0012;
        private const int WM_KEYDOWN = 0x0100;
        private const int WM_KEYUP = 0x0101;
        private const int WM_SYSKEYDOWN = 0x0104;
        private const int WM_SYSKEYUP = 0x0105;

        private const int WM_MOUSEMOVE = 0x0200;
        private const int WM_LBUTTONDOWN = 0x0201;
        private const int WM_LBUTTONUP = 0x0202;
        private const int WM_RBUTTONDOWN = 0x0204;
        private const int WM_RBUTTONUP = 0x0205;
        private const int WM_MBUTTONDOWN = 0x0207;
        private const int WM_MBUTTONUP = 0x0208;
        private const int WM_MOUSEWHEEL = 0x020A;

        private const uint EM_GETPASSWORDCHAR = 0x00D2;
        private const uint SMTO_ABORTIFHUNG = 0x0002;

        private const int SM_XVIRTUALSCREEN = 76;
        private const int SM_YVIRTUALSCREEN = 77;
        private const int SM_CXVIRTUALSCREEN = 78;
        private const int SM_CYVIRTUALSCREEN = 79;

        private delegate IntPtr HookProc(int nCode, IntPtr wParam, IntPtr lParam);

        private static HookProc _kbProc;
        private static HookProc _mouseProc;
        private static IntPtr _kbHook = IntPtr.Zero;
        private static IntPtr _mouseHook = IntPtr.Zero;

        private static uint _uiThreadId = 0;
        private static int _stopping = 0;
        private static int _privacyActive = 0;
        private static long _lastMouseMoveTick = 0;
        private static long _lastPrivacyTypeTick = 0;
        private static long _lastMetricsTick = 0;
        private static int _vx = 0;
        private static int _vy = 0;
        private static int _vw = 1920;
        private static int _vh = 1080;

        private static AutomationFocusChangedEventHandler _focusHandler;
        private static readonly AutoResetEvent _focusSignal = new AutoResetEvent(true);

        private static readonly object _vkLock = new object();
        private static readonly HashSet<int> _heldVks = new HashSet<int>();
        private static readonly BlockingCollection<string> _outQueue = new BlockingCollection<string>(1024);

        [StructLayout(LayoutKind.Sequential)]
        private struct POINT
        {
            public int x;
            public int y;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct RECT
        {
            public int left;
            public int top;
            public int right;
            public int bottom;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct KBDLLHOOKSTRUCT
        {
            public uint vkCode;
            public uint scanCode;
            public uint flags;
            public uint time;
            public UIntPtr dwExtraInfo;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct MSLLHOOKSTRUCT
        {
            public POINT pt;
            public uint mouseData;
            public uint flags;
            public uint time;
            public UIntPtr dwExtraInfo;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct GUITHREADINFO
        {
            public int cbSize;
            public int flags;
            public IntPtr hwndActive;
            public IntPtr hwndFocus;
            public IntPtr hwndCapture;
            public IntPtr hwndMenuOwner;
            public IntPtr hwndMoveSize;
            public IntPtr hwndCaret;
            public RECT rcCaret;
        }

        [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        private static extern IntPtr SetWindowsHookEx(int idHook, HookProc lpfn, IntPtr hMod, uint dwThreadId);

        [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool UnhookWindowsHookEx(IntPtr hhk);

        [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        private static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);

        [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        private static extern IntPtr GetModuleHandle(string lpModuleName);

        [DllImport("kernel32.dll")]
        private static extern uint GetCurrentThreadId();

        [DllImport("user32.dll", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool PostThreadMessage(uint idThread, uint Msg, IntPtr wParam, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern int GetSystemMetrics(int nIndex);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool GetGUIThreadInfo(uint idThread, ref GUITHREADINFO lpgui);

        [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        private static extern IntPtr SendMessageTimeout(
            IntPtr hWnd,
            uint Msg,
            IntPtr wParam,
            IntPtr lParam,
            uint fuFlags,
            uint uTimeout,
            out IntPtr lpdwResult
        );

        [STAThread]
        private static void Main(string[] args)
        {
            int parentPid = ParseParentPid(args);
            _uiThreadId = GetCurrentThreadId();

            Thread writerThread = new Thread(OutputWriterLoop);
            writerThread.IsBackground = true;
            writerThread.Start();

            Thread privacyThread = new Thread(PrivacyMonitorLoop);
            privacyThread.IsBackground = true;
            privacyThread.SetApartmentState(ApartmentState.MTA);
            privacyThread.Start();

            if (parentPid > 0)
            {
                Thread watchThread = new Thread(() => ParentWatchLoop(parentPid));
                watchThread.IsBackground = true;
                watchThread.Start();
            }

            _kbProc = new HookProc(KeyboardHookCallback);
            _mouseProc = new HookProc(MouseHookCallback);

            IntPtr mod = IntPtr.Zero;
            using (Process cur = Process.GetCurrentProcess())
            {
                if (cur.MainModule != null)
                {
                    mod = GetModuleHandle(cur.MainModule.ModuleName);
                }
            }

            _kbHook = SetWindowsHookEx(WH_KEYBOARD_LL, _kbProc, mod, 0);
            _mouseHook = SetWindowsHookEx(WH_MOUSE_LL, _mouseProc, mod, 0);

            Enqueue("{\"kind\":\"ready\"}");

            try
            {
                Application.Run();
            }
            finally
            {
                Interlocked.Exchange(ref _stopping, 1);
                if (_kbHook != IntPtr.Zero) UnhookWindowsHookEx(_kbHook);
                if (_mouseHook != IntPtr.Zero) UnhookWindowsHookEx(_mouseHook);
                _outQueue.CompleteAdding();
            }
        }

        private static int ParseParentPid(string[] args)
        {
            if (args == null) return 0;
            for (int i = 0; i < args.Length - 1; i++)
            {
                if (string.Equals(args[i], "--parent-pid", StringComparison.OrdinalIgnoreCase))
                {
                    int pid;
                    if (int.TryParse(args[i + 1], out pid) && pid > 0)
                    {
                        return pid;
                    }
                }
            }
            return 0;
        }

        private static void Enqueue(string jsonLine)
        {
            if (Volatile.Read(ref _stopping) != 0) return;
            try
            {
                _outQueue.TryAdd(jsonLine);
            }
            catch
            {
                // Ignore if queue is completed during shutdown
            }
        }

        private static void OutputWriterLoop()
        {
            try
            {
                using (StreamWriter sw = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)))
                {
                    sw.AutoFlush = true;
                    foreach (string line in _outQueue.GetConsumingEnumerable())
                    {
                        sw.WriteLine(line);
                    }
                }
            }
            catch
            {
                // Ignore broken pipe when parent closes
                RequestQuit();
            }
        }

        private static void ParentWatchLoop(int parentPid)
        {
            try
            {
                using (Process parent = Process.GetProcessById(parentPid))
                {
                    parent.WaitForExit();
                }
            }
            catch
            {
                // Parent already exited or inaccessible
            }
            RequestQuit();
        }

        private static void RequestQuit()
        {
            if (Interlocked.Exchange(ref _stopping, 1) == 0)
            {
                try { _focusSignal.Set(); } catch { }
                if (_uiThreadId != 0)
                {
                    PostThreadMessage(_uiThreadId, WM_QUIT, IntPtr.Zero, IntPtr.Zero);
                }
            }
        }

        private static IntPtr KeyboardHookCallback(int nCode, IntPtr wParam, IntPtr lParam)
        {
            if (nCode >= 0)
            {
                try
                {
                    int msg = wParam.ToInt32();
                    bool isDown = (msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN);
                    bool isUp = (msg == WM_KEYUP || msg == WM_SYSKEYUP);
                    if (isDown || isUp)
                    {
                        KBDLLHOOKSTRUCT info = (KBDLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(KBDLLHOOKSTRUCT));
                        int vk = (int)info.vkCode;
                        if (vk > 0 && vk <= 255)
                        {
                            if (Volatile.Read(ref _privacyActive) != 0)
                            {
                                // Never expose key codes while focused in a password input
                                if (isDown)
                                {
                                    long now = Stopwatch.GetTimestamp();
                                    long prev = Interlocked.Read(ref _lastPrivacyTypeTick);
                                    if ((now - prev) * 1000 / Stopwatch.Frequency >= 45)
                                    {
                                        Interlocked.Exchange(ref _lastPrivacyTypeTick, now);
                                        Enqueue("{\"kind\":\"privacyTyping\"}");
                                    }
                                }
                            }
                            else if (isDown)
                            {
                                bool repeat;
                                lock (_vkLock)
                                {
                                    repeat = !_heldVks.Add(vk);
                                }
                                Enqueue(
                                    "{\"kind\":\"keyDown\",\"vk\":"
                                        + vk.ToString(CultureInfo.InvariantCulture)
                                        + ",\"repeat\":"
                                        + (repeat ? "true" : "false")
                                        + "}"
                                );
                            }
                            else
                            {
                                lock (_vkLock)
                                {
                                    _heldVks.Remove(vk);
                                }
                                Enqueue("{\"kind\":\"keyUp\",\"vk\":" + vk.ToString(CultureInfo.InvariantCulture) + "}");
                            }
                        }
                    }
                }
                catch
                {
                    // Never break the OS hook chain
                }
            }
            return CallNextHookEx(_kbHook, nCode, wParam, lParam);
        }

        private static IntPtr MouseHookCallback(int nCode, IntPtr wParam, IntPtr lParam)
        {
            if (nCode >= 0)
            {
                try
                {
                    int msg = wParam.ToInt32();
                    MSLLHOOKSTRUCT info = (MSLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(MSLLHOOKSTRUCT));
                    if (msg == WM_MOUSEMOVE)
                    {
                        long now = Stopwatch.GetTimestamp();
                        long prev = Interlocked.Read(ref _lastMouseMoveTick);
                        if ((now - prev) * 1000 / Stopwatch.Frequency >= 16)
                        {
                            Interlocked.Exchange(ref _lastMouseMoveTick, now);
                            long prevM = Interlocked.Read(ref _lastMetricsTick);
                            if (prevM == 0 || (now - prevM) * 1000 / Stopwatch.Frequency >= 3000)
                            {
                                Interlocked.Exchange(ref _lastMetricsTick, now);
                                _vx = GetSystemMetrics(SM_XVIRTUALSCREEN);
                                _vy = GetSystemMetrics(SM_YVIRTUALSCREEN);
                                _vw = Math.Max(1, GetSystemMetrics(SM_CXVIRTUALSCREEN));
                                _vh = Math.Max(1, GetSystemMetrics(SM_CYVIRTUALSCREEN));
                            }
                            double nx = Math.Max(0.0, Math.Min(1.0, (double)(info.pt.x - _vx) / (double)_vw));
                            double ny = Math.Max(0.0, Math.Min(1.0, (double)(info.pt.y - _vy) / (double)_vh));
                            Enqueue(
                                "{\"kind\":\"mouseMove\",\"nx\":"
                                    + nx.ToString("0.000", CultureInfo.InvariantCulture)
                                    + ",\"ny\":"
                                    + ny.ToString("0.000", CultureInfo.InvariantCulture)
                                    + "}"
                            );
                        }
                    }
                    else if (msg == WM_LBUTTONDOWN) Enqueue("{\"kind\":\"mouseDown\",\"button\":\"left\"}");
                    else if (msg == WM_LBUTTONUP) Enqueue("{\"kind\":\"mouseUp\",\"button\":\"left\"}");
                    else if (msg == WM_RBUTTONDOWN) Enqueue("{\"kind\":\"mouseDown\",\"button\":\"right\"}");
                    else if (msg == WM_RBUTTONUP) Enqueue("{\"kind\":\"mouseUp\",\"button\":\"right\"}");
                    else if (msg == WM_MBUTTONDOWN) Enqueue("{\"kind\":\"mouseDown\",\"button\":\"middle\"}");
                    else if (msg == WM_MBUTTONUP) Enqueue("{\"kind\":\"mouseUp\",\"button\":\"middle\"}");
                    else if (msg == WM_MOUSEWHEEL)
                    {
                        short rawDelta = unchecked((short)((info.mouseData >> 16) & 0xFFFF));
                        double delta = rawDelta / 120.0;
                        Enqueue("{\"kind\":\"mouseWheel\",\"delta\":" + delta.ToString("0.##", CultureInfo.InvariantCulture) + "}");
                    }
                }
                catch
                {
                    // Never break the OS hook chain
                }
            }
            return CallNextHookEx(_mouseHook, nCode, wParam, lParam);
        }

        private static bool IsFocusedPasswordField()
        {
            try
            {
                AutomationElement focused = AutomationElement.FocusedElement;
                if (focused != null && focused.Current.IsPassword)
                {
                    return true;
                }
            }
            catch
            {
                // Fallback to Win32 EM_GETPASSWORDCHAR check below
            }

            try
            {
                GUITHREADINFO gti = new GUITHREADINFO();
                gti.cbSize = Marshal.SizeOf(typeof(GUITHREADINFO));
                if (GetGUIThreadInfo(0, ref gti) && gti.hwndFocus != IntPtr.Zero)
                {
                    IntPtr pwdChar = IntPtr.Zero;
                    IntPtr ok = SendMessageTimeout(
                        gti.hwndFocus,
                        EM_GETPASSWORDCHAR,
                        IntPtr.Zero,
                        IntPtr.Zero,
                        SMTO_ABORTIFHUNG,
                        50,
                        out pwdChar
                    );
                    if (ok != IntPtr.Zero && pwdChar != IntPtr.Zero)
                    {
                        return true;
                    }
                }
            }
            catch
            {
                // Ignore restricted/elevated window inspection errors
            }
            return false;
        }

        private static void OnFocusChanged(object sender, AutomationFocusChangedEventArgs e)
        {
            try
            {
                _focusSignal.Set();
            }
            catch
            {
                // Ignore during shutdown
            }
        }

        private static void PrivacyMonitorLoop()
        {
            bool currentPrivacy = false;
            int nonPwdStreak = 0;

            try
            {
                _focusHandler = new AutomationFocusChangedEventHandler(OnFocusChanged);
                Automation.AddAutomationFocusChangedEventHandler(_focusHandler);
            }
            catch
            {
                _focusHandler = null;
            }

            try
            {
                while (Volatile.Read(ref _stopping) == 0)
                {
                    bool isPwd = IsFocusedPasswordField();
                    if (isPwd)
                    {
                        nonPwdStreak = 0;
                        if (!currentPrivacy)
                        {
                            currentPrivacy = true;
                            Interlocked.Exchange(ref _privacyActive, 1);
                            lock (_vkLock)
                            {
                                _heldVks.Clear();
                            }
                            Enqueue("{\"kind\":\"privacy\",\"active\":true}");
                        }
                    }
                    else if (currentPrivacy)
                    {
                        nonPwdStreak++;
                        if (nonPwdStreak >= 2)
                        {
                            currentPrivacy = false;
                            Interlocked.Exchange(ref _privacyActive, 0);
                            Enqueue("{\"kind\":\"privacy\",\"active\":false}");
                        }
                    }

                    int waitMs = currentPrivacy ? 180 : (_focusHandler != null ? 1500 : 250);
                    _focusSignal.WaitOne(waitMs);
                }
            }
            finally
            {
                if (_focusHandler != null)
                {
                    try
                    {
                        Automation.RemoveAutomationFocusChangedEventHandler(_focusHandler);
                    }
                    catch
                    {
                        // Ignore cleanup error
                    }
                }
            }
        }
    }
}
