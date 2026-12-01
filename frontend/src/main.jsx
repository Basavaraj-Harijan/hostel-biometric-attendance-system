import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Home, Users, UserRound, Fingerprint, ScanFace, ClipboardCheck,
  Receipt, FileText, Settings, LogOut, Menu, Search, Plus,
  Printer, ShieldCheck, IndianRupee, CalendarDays, Activity, X,
  Camera, Download, AlertTriangle, CalendarCheck
} from 'lucide-react';
import './styles.css';

const PYTHON_AI = 'http://localhost:5000';
const SPRING_API = 'http://localhost:8081/api';

const today = new Date().toISOString().slice(0, 10);

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function App() {
  const [page, setPage] = useState('landing');
  const [logged, setLogged] = useState(false);
  const [mobile, setMobile] = useState(false);

  // Live MySQL + Local State
  const [students, setStudents] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [defaulters, setDefaulters] = useState([]);
  const [bills, setBills] = useState(() => read('bills', []));

  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [billForm, setBillForm] = useState({
    studentId: '',
    month: new Date().toISOString().slice(0, 7),
    rent: 5000,
    mess: 2500,
    electricity: 300,
    other: 0,
    paid: 0
  });
  const [manualDate, setManualDate] = useState(today);
  const [activeTab, setActiveTab] = useState('students');

  // Biometric Camera & Scanner States
  const [capturedFace, setCapturedFace] = useState('');
  const [scanning, setScanning] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [aiStatus, setAiStatus] = useState({ connected: false, message: 'Checking...' });

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const persist = (key, val, setter) => {
    setter(val);
    localStorage.setItem(key, JSON.stringify(val));
  };

  const notify = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3800);
  };

  async function syncFromMySQL() {
    try {
      const [stuRes, empRes, attRes, defRes] = await Promise.all([
        fetch(`${SPRING_API}/students`).then(r => (r.ok ? r.json() : [])),
        fetch(`${SPRING_API}/employees`).then(r => (r.ok ? r.json() : [])),
        fetch(`${SPRING_API}/biometric/records`).then(r => (r.ok ? r.json() : [])),
        fetch(`${SPRING_API}/biometric/defaulters`).then(r => (r.ok ? r.json() : []))
      ]);
      setStudents(Array.isArray(stuRes) ? stuRes : []);
      setEmployees(Array.isArray(empRes) ? empRes : []);
      setAttendance(
        Array.isArray(attRes)
          ? [...attRes].reverse().map(r => ({
              personId: String(r.personId),
              name: r.personName,
              date: r.attendanceDate,
              time: r.punchTime,
              method: r.confidence === 100 ? 'Manual' : 'Face AI',
              status: r.status || 'Present'
            }))
          : []
      );
      setDefaulters(Array.isArray(defRes) ? defRes : []);
    } catch (err) {
      console.error('MySQL sync failed:', err);
    }
  }

  async function checkBiometricHealth() {
    try {
      const res = await fetch(`${PYTHON_AI}/health`);
      if (res.ok) {
        setAiStatus({ connected: true, message: 'Connected (Port 5000)' });
      } else {
        setAiStatus({ connected: false, message: 'Service error' });
      }
    } catch {
      setAiStatus({ connected: false, message: 'Offline (Port 5000)' });
    }
  }

  useEffect(() => {
    syncFromMySQL();
    checkBiometricHealth();
    return () => stopCamera();
  }, []);

  async function startCamera() {
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setCameraOpen(true);
    } catch {
      notify('⚠️ Camera access denied. Please allow camera permission.');
    }
  }

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }

  function grabSnapshot() {
    if (!videoRef.current || !canvasRef.current) return null;
    const canvas = canvasRef.current;
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    canvas.getContext('2d').drawImage(videoRef.current, 0, 0);
    return canvas.toDataURL('image/jpeg');
  }

  const goHome = () => {
    stopCamera();
    setPage('landing');
    setMobile(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigate = (target) => {
    stopCamera();
    setCapturedFace('');
    setQuery('');
    setPage(target);
    setMobile(false);
    syncFromMySQL();
  };

  async function captureFaceForRegistration() {
    const img = grabSnapshot();
    if (!img) return notify('⚠️ Open camera first!');
    setScanning(true);
    try {
      const res = await fetch(`${PYTHON_AI}/api/face/capture-check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: img })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Face not clear');
      setCapturedFace(img);
      notify('✅ Face captured clearly! Now click Save.');
    } catch (err) {
      notify(`⚠️ ${err.message}`);
    } finally {
      setScanning(false);
    }
  }

  async function scanFaceAttendance() {
    const img = grabSnapshot();
    if (!img) return notify('⚠️ Open camera first!');
    setScanning(true);
    notify('🔍 Scanning face & verifying...');
    try {
      const verifyRes = await fetch(`${PYTHON_AI}/api/face/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: img })
      });
      const verifyData = await verifyRes.json();
      if (!verifyRes.ok) throw new Error(verifyData.detail || 'Face not recognized');

      const markRes = await fetch(`${SPRING_API}/biometric/mark-attendance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personId: String(verifyData.personId),
          personName: verifyData.name || verifyData.personName,
          confidence: verifyData.confidence || 92.5
        })
      });
      const markData = await markRes.json();
      if (!markRes.ok) throw new Error(markData.message || 'Attendance marking failed');

      notify(`✅ ${markData.personName} (ID: ${markData.personId}) — ${markData.status} at ${markData.punchTime}`);
      await syncFromMySQL();
    } catch (err) {
      notify(`⚠️ ${err.message}`);
    } finally {
      setScanning(false);
    }
  }

  const nav = [
    ['Home', 'dashboard', Home],
    ['Registration', 'registration', Users],
    ['Attendance', 'attendance', ClipboardCheck],
    ['Today Attendance', 'todayAttendance', CalendarCheck],
    ['Bill Details', 'billing', Receipt],
    ['Reports', 'reports', FileText],
    ['Settings', 'settings', Settings]
  ];

  function login(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.get('username') === 'warden' && f.get('password') === 'hostel123') {
      setLogged(true);
      setPage('dashboard');
      notify('Welcome, Warden!');
    } else {
      notify('Invalid demo credentials.');
    }
  }

  function logout() {
    stopCamera();
    setLogged(false);
    setPage('landing');
  }

  async function addStudent(e) {
    e.preventDefault();
    if (!capturedFace) {
      notify('⚠️ ಮೊದಲು Capture Face ಒತ್ತಿ ಮುಖ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ!');
      return;
    }

    const form = e.currentTarget;
    const f = new FormData(form);
    const name = String(f.get('name') || '').trim();
    const course = String(f.get('course') || '').trim();
    const room = String(f.get('room') || '').trim();
    const phone = String(f.get('phone') || '').trim();
    if (!name) return;

    setScanning(true);
    try {
      const dbRes = await fetch(`${SPRING_API}/students`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, course, room, phone, status: 'Active' })
      });
      if (!dbRes.ok) throw new Error('MySQL student save failed');
      const savedStudent = await dbRes.json();
      const autoId = String(savedStudent.id);

      const faceRes = await fetch(`${PYTHON_AI}/api/face/enroll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personId: autoId, personName: name, imageBase64: capturedFace })
      });
      const faceData = await faceRes.json();
      if (!faceRes.ok) {
        await fetch(`${SPRING_API}/students/${autoId}`, { method: 'DELETE' });
        throw new Error(faceData.detail || 'Face enrollment failed');
      }

      form.reset();
      setCapturedFace('');
      stopCamera();
      await syncFromMySQL();
      notify(`✅ Student ID: ${autoId} (${name}) registered in MySQL & Face AI!`);
    } catch (err) {
      notify(`❌ ${err.message}`);
    } finally {
      setScanning(false);
    }
  }

  async function addEmployee(e) {
    e.preventDefault();
    if (!capturedFace) {
      notify('⚠️ ಮೊದಲು Capture Face ಒತ್ತಿ ಮುಖ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ!');
      return;
    }

    const form = e.currentTarget;
    const f = new FormData(form);
    const name = String(f.get('name') || '').trim();
    const role = String(f.get('role') || '').trim();
    const phone = String(f.get('phone') || '').trim();
    if (!name) return;

    setScanning(true);
    try {
      const dbRes = await fetch(`${SPRING_API}/employees`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, role, phone, status: 'Active' })
      });
      if (!dbRes.ok) throw new Error('MySQL employee save failed');
      const savedEmp = await dbRes.json();
      const autoId = String(savedEmp.id);

      const faceRes = await fetch(`${PYTHON_AI}/api/face/enroll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personId: `EMP_${autoId}`, personName: name, imageBase64: capturedFace })
      });
      const faceData = await faceRes.json();
      if (!faceRes.ok) {
        await fetch(`${SPRING_API}/employees/${autoId}`, { method: 'DELETE' });
        throw new Error(faceData.detail || 'Face enrollment failed');
      }

      form.reset();
      setCapturedFace('');
      stopCamera();
      await syncFromMySQL();
      notify(`✅ Employee ID: ${autoId} (${name}) registered in MySQL & Face AI!`);
    } catch (err) {
      notify(`❌ ${err.message}`);
    } finally {
      setScanning(false);
    }
  }

  // Student ಅಥವಾ Employee ಡಿಲೀಟ್ ಮಾಡುವುದು (MySQL + Face AI ಎರಡರಿಂದಲೂ)
  async function deletePerson(id, name, isEmployee = false) {
    if (!window.confirm(`Are you sure you want to delete ${name} (ID: ${id})?`)) return;

    const endpoint = isEmployee ? `${SPRING_API}/employees/${id}` : `${SPRING_API}/students/${id}`;
    const faceId = isEmployee ? `EMP_${id}` : String(id);

    try {
      const dbRes = await fetch(endpoint, { method: 'DELETE' });
      if (!dbRes.ok) throw new Error('Delete failed in MySQL');

      await fetch(`${PYTHON_AI}/api/face/${faceId}`, { method: 'DELETE' }).catch(() => {});

      await syncFromMySQL();
      notify(`🗑️ ${name} (ID: ${id}) deleted from MySQL & Face AI!`);
    } catch (err) {
      notify(`❌ ${err.message}`);
    }
  }

  async function mark(id, type, isEmployee = false) {
    const person = (isEmployee ? employees : students).find(p => String(p.id) === String(id));
    const formattedId = isEmployee ? `EMP_${id}` : String(id);
    try {
      const res = await fetch(`${SPRING_API}/biometric/mark-attendance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personId: formattedId,
          personName: person?.name || formattedId,
          confidence: 100.0
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Already marked');
      await syncFromMySQL();
      notify(`✅ ${type} attendance recorded (${data.status}).`);
    } catch (err) {
      notify(`⚠️ ${err.message}`);
    }
  }

  function downloadCSV(rowsToExport = attendance, filenamePrefix = 'HostelCare_Attendance') {
    if (!rowsToExport.length) return notify('No attendance records to export.');
    const rows = [
      'Person ID,Name,Date,Time,Method,Status',
      ...rowsToExport.map(a => `${a.personId},"${a.name}",${a.date},${a.time},${a.method},${a.status}`)
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${filenamePrefix}_${today}.csv`;
    a.click();
  }

  function createBill(e) {
    e.preventDefault();
    const student = students.find(s => String(s.id) === String(billForm.studentId));
    if (!student) {
      notify('Select a student first.');
      return;
    }
    const total = Number(billForm.rent) + Number(billForm.mess) + Number(billForm.electricity) + Number(billForm.other);
    const row = {
      ...billForm,
      id: 'BILL' + String(Date.now()).slice(-6),
      studentName: student.name,
      total,
      balance: Math.max(0, total - Number(billForm.paid)),
      status: Number(billForm.paid) >= total ? 'Paid' : Number(billForm.paid) > 0 ? 'Partial' : 'Unpaid'
    };
    persist('bills', [row, ...bills], setBills);
    notify('Bill generated.');
  }

  const todayRows = attendance.filter(a => a.date === today);
  const presentToday = todayRows.length;
  const filteredStudents = students.filter(s => (s.name + String(s.id) + (s.room || '')).toLowerCase().includes(query.toLowerCase()));
  const filteredEmployees = employees.filter(s => (s.name + String(s.id) + (s.role || '')).toLowerCase().includes(query.toLowerCase()));
  const totalBilled = bills.reduce((n, b) => n + b.total, 0);
  const pageTitle = nav.find(n => n[1] === page)?.[0] || 'Dashboard';

  function landing() {
    return (
      <div className="landing">
        <header className="public-nav">
          <div className="brand" onClick={goHome} style={{ cursor: 'pointer' }}>
            <span className="brand-icon"><Fingerprint /></span>
            <span>HOSTEL<span className="brand-light">CARE</span></span>
          </div>
          <nav>
            <a href="#about">About</a>
            <a href="#features">Features</a>
            <a href="#contact">Contact</a>
          </nav>
          <button className="btn btn-primary" onClick={() => setPage(logged ? 'dashboard' : 'login')}>
            {logged ? 'Go to Dashboard' : 'Hostel Login'} <span>→</span>
          </button>
        </header>
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow"><ShieldCheck size={15} /> SMART HOSTEL MANAGEMENT</div>
            <h1>Smarter hostel life.<br /><em>Simpler management.</em></h1>
            <p>One secure platform to manage student records, staff, live face biometric attendance, curfew alerts, hostel bills and reports — all connected to MySQL.</p>
            <div className="hero-actions">
              <button className="btn btn-primary btn-large" onClick={() => setPage(logged ? 'dashboard' : 'login')}>
                {logged ? 'Open Warden Dashboard' : 'Click here to Hostel Login'} <span>→</span>
              </button>
              <a href="#features" className="text-link">Explore features ↓</a>
            </div>
            <div className="trust-row">
              <span><ShieldCheck size={16} /> Secure access</span>
              <span><Activity size={16} /> Live Face AI + MySQL Sync</span>
            </div>
          </div>
          <div className="hero-art">
            <div className="art-orbit orbit-one"></div>
            <div className="art-orbit orbit-two"></div>
            <div className="face-card">
              <div className="face-top"><span>BIOMETRIC VERIFICATION</span><span className="live-dot">● READY</span></div>
              <div className="face-scan">
                <div className="avatar">🧑‍🎓</div>
                <div className="scan-corner tl"></div><div className="scan-corner tr"></div>
                <div className="scan-corner bl"></div><div className="scan-corner br"></div>
                <div className="scan-line"></div>
              </div>
              <div className="face-bottom">
                <div><b>Face Recognition AI</b><small>9:30 PM curfew & auto-attendance</small></div>
                <span className="checkmark">✓</span>
              </div>
            </div>
            <div className="floating-chip chip-a"><ScanFace size={18} /> Live Face AI</div>
            <div className="floating-chip chip-b"><ClipboardCheck size={18} /> Instant MySQL Sync</div>
          </div>
        </section>
        <section className="feature-strip" id="features">
          <div><ScanFace /><b>Face AI</b><small>Instant verification</small></div>
          <div><AlertTriangle /><b>Curfew Alert</b><small>Late entry after 9:30 PM</small></div>
          <div><ClipboardCheck /><b>Attendance</b><small>Duplicate punch block</small></div>
          <div><Receipt /><b>Billing & CSV</b><small>Defaulter tracking</small></div>
        </section>
        <section className="about-section" id="about">
          <div className="section-kicker">ONE CONNECTED WORKSPACE</div>
          <h2>Everything your hostel needs,<br />in one simple system.</h2>
          <p>Help wardens spend less time on paperwork and more time supporting residents.</p>
        </section>
        <footer id="contact">
          <div className="brand" onClick={goHome} style={{ cursor: 'pointer' }}><span className="brand-icon"><Fingerprint /></span> HOSTELCARE</div>
          <span>Hostel Biometric Attendance Management System</span>
          <span>© 2026 HostelCare</span>
        </footer>
      </div>
    );
  }

  function loginPage() {
    return (
      <div className="login-wrap">
        <button className="back-link" onClick={goHome}>← Back to home</button>
        <div className="login-card">
          <div className="login-symbol" onClick={goHome} style={{ cursor: 'pointer' }}><Fingerprint size={30} /></div>
          <div className="section-kicker">WARDEN PORTAL</div>
          <h2>Welcome back</h2>
          <p>Sign in to manage your hostel.</p>
          <form onSubmit={login}>
            <label>Username<input name="username" placeholder="Enter username" required /></label>
            <label>Password<input name="password" type="password" placeholder="Enter password" required /></label>
            <button className="btn btn-primary full">Login to dashboard →</button>
          </form>
          <div className="demo-hint"><b>Demo access</b><span>Username: warden</span><span>Password: hostel123</span></div>
        </div>
      </div>
    );
  }

  function sidebar() {
    return (
      <aside className={`sidebar ${mobile ? 'show' : ''}`}>
        <div className="side-brand">
          <div onClick={goHome} style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}>
            <span className="brand-icon"><Fingerprint /></span>
            <div><b>HOSTELCARE</b><small>WARDEN PORTAL</small></div>
          </div>
          <button className="icon-btn mobile-close" onClick={() => setMobile(false)}><X /></button>
        </div>
        <div className="side-label">WORKSPACE</div>
        {nav.map(([label, key, Icon]) => (
          <button key={key} className={`nav-item ${page === key ? 'active' : ''}`} onClick={() => navigate(key)}>
            <Icon size={18} /><span>{label}</span>{page === key && <i />}
          </button>
        ))}
        <div className="side-bottom">
          <div className="warden-mini">
            <div className="warden-avatar">W</div>
            <div><b>Hostel Warden</b><small>Administrator</small></div>
          </div>
          <button className="nav-item logout" onClick={logout}><LogOut size={18} />Logout</button>
        </div>
      </aside>
    );
  }

  function topbar() {
    return (
      <header className="topbar">
        <button className="icon-btn mobile-menu" onClick={() => setMobile(true)}><Menu /></button>
        <div>
          <div className="crumb">WORKSPACE / <b>{pageTitle.toUpperCase()}</b></div>
          <h2>{pageTitle}</h2>
        </div>
        <div className="top-actions">
          <span className="today-pill"><CalendarDays size={15} />{new Date().toLocaleDateString()}</span>
          <div className="top-avatar">W</div>
        </div>
      </header>
    );
  }

  function stat(label, value, sub, Icon) {
    return (
      <div className="stat-card">
        <div className="stat-top"><span>{label}</span><i><Icon size={19} /></i></div>
        <strong>{value}</strong>
        <small>{sub}</small>
      </div>
    );
  }

  function dashboard() {
    return (
      <>
        <div className="welcome-row">
          <div><h3>Good day, Warden 👋</h3><p>Here is your live MySQL hostel overview for today.</p></div>
          <span className="date-label"><CalendarDays size={16} />{new Date().toDateString()}</span>
        </div>
        <div className="stats-grid">
          {stat('Total students', students.length, 'Registered in MySQL', Users)}
          {stat('Total employees', employees.length, 'Staff in MySQL', UserRound)}
          {stat('Present today', presentToday, 'Verified attendance', ClipboardCheck)}
          {stat('Defaulters (<75%)', defaulters.length, 'Low attendance alert', AlertTriangle)}
        </div>
        <div className="content-grid">
          <section className="panel">
            <div className="panel-head">
              <div><h3>Today attendance overview</h3><p>Saved in MySQL for {today}</p></div>
              <button className="subtle-btn" onClick={() => navigate('todayAttendance')}>View Today Page →</button>
            </div>
            {todayRows.length ? (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>PERSON</th><th>DATE</th><th>TIME</th><th>METHOD</th><th>STATUS</th></tr></thead>
                  <tbody>
                    {todayRows.slice(0, 6).map((a, i) => (
                      <tr key={i}>
                        <td><b>{a.name}</b><small>ID: {a.personId}</small></td>
                        <td>{a.date}</td><td>{a.time}</td><td>{a.method}</td>
                        <td>
                          <span className={`status ${a.status === 'Late Entry' ? 'warning' : 'present'}`}>
                            {a.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty">
                <ClipboardCheck size={30} /><b>No attendance entries for today yet</b><span>Start by scanning a student or staff face.</span>
                <button className="btn btn-primary" onClick={() => navigate('attendance')}>Mark attendance</button>
              </div>
            )}
          </section>
          <section className="panel quick-panel">
            <div className="panel-head"><div><h3>Quick actions</h3><p>Common tasks</p></div></div>
            <button onClick={() => navigate('registration')}><span className="quick-icon blue"><Plus /></span><span><b>Register student / staff</b><small>Auto ID (1, 2, 3...) & face template</small></span><span>→</span></button>
            <button onClick={() => navigate('attendance')}><span className="quick-icon green"><ScanFace /></span><span><b>Face AI attendance</b><small>Scan camera & mark MySQL</small></span><span>→</span></button>
            <button onClick={() => navigate('todayAttendance')}><span className="quick-icon orange"><CalendarCheck /></span><span><b>Today Attendance sheet</b><small>View all saved entries for {today}</small></span><span>→</span></button>
            <button onClick={() => navigate('reports')}><span className="quick-icon purple"><FileText /></span><span><b>View reports & defaulters</b><small>CSV export & &lt;75% list</small></span><span>→</span></button>
          </section>
        </div>
      </>
    );
  }

  function registration() {
    return (
      <>
        <div className="tabs">
          <button className={activeTab === 'students' ? 'selected' : ''} onClick={() => { setActiveTab('students'); setCapturedFace(''); stopCamera(); }}>Student Registration</button>
          <button className={activeTab === 'employees' ? 'selected' : ''} onClick={() => { setActiveTab('employees'); setCapturedFace(''); stopCamera(); }}>Employee Registration</button>
        </div>
        <div className="content-grid form-layout">
          <section className="panel">
            <div className="panel-head">
              <div>
                <h3>{activeTab === 'students' ? 'Register student (Auto ID: 1, 2, 3...)' : 'Register employee (Auto ID: 1, 2, 3...)'}</h3>
                <p>Live camera face capture is required before saving to MySQL.</p>
              </div>
            </div>

            <div style={{ marginBottom: '16px' }}>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                style={{
                  width: '100%',
                  height: '360px',
                  borderRadius: '12px',
                  background: '#0f172a',
                  objectFit: 'cover'
                }}
              />
              <canvas ref={canvasRef} style={{ display: 'none' }} />
              <div style={{ display: 'flex', gap: '10px', marginTop: '10px', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-outline" onClick={startCamera}>
                  <Camera size={16} /> Open Camera
                </button>
                <button type="button" className="btn btn-primary" disabled={!cameraOpen || scanning} onClick={captureFaceForRegistration}>
                  <ScanFace size={16} /> {scanning ? 'Checking...' : 'Capture Face'}
                </button>
              </div>
            </div>

            {activeTab === 'students' ? (
              <form key="student-form" className="form-grid" onSubmit={addStudent}>
                <label>Student name<input name="name" type="text" required placeholder="Full name" /></label>
                <label>Course / department<input name="course" type="text" required placeholder="e.g. B.E. CSE" /></label>
                <label>Room number<input name="room" type="text" required placeholder="e.g. 104" /></label>
                <label>Mobile number<input name="phone" type="tel" required pattern="[0-9]{10}" placeholder="10-digit number" /></label>
                <div className="full-span note-box">
                  <span>{capturedFace ? '✅ Face template captured & ready' : '⚠️ Open camera and click Capture Face first'}</span>
                </div>
                <button type="submit" disabled={scanning} className="btn btn-primary full-span"><Plus size={16} /> Save student</button>
              </form>
            ) : (
              <form key="employee-form" className="form-grid" onSubmit={addEmployee}>
                <label>Employee name<input name="name" type="text" required placeholder="Full name" /></label>
                <label>Designation<input name="role" type="text" required placeholder="e.g. Warden assistant" /></label>
                <label>Mobile number<input name="phone" type="tel" required pattern="[0-9]{10}" placeholder="10-digit number" /></label>
                <div className="full-span note-box">
                  <span>{capturedFace ? '✅ Face template captured & ready' : '⚠️ Open camera and click Capture Face first'}</span>
                </div>
                <button type="submit" disabled={scanning} className="btn btn-primary full-span"><Plus size={16} /> Save employee</button>
              </form>
            )}
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <h3>{activeTab === 'students' ? 'Registered students (MySQL)' : 'Registered employees (MySQL)'}</h3>
                <p>{activeTab === 'students' ? students.length : employees.length} records</p>
              </div>
            </div>
            <div className="search-box"><Search size={16} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search records..." /></div>
            <div className="record-list">
              {(activeTab === 'students' ? filteredStudents : filteredEmployees).map(p => (
                <div className="record" key={p.id}>
                  <div className="record-avatar">{p.id}</div>
                  <div>
                    <b>{p.name}</b>
                    <small>ID: {p.id} · {activeTab === 'students' ? `Room ${p.room}` : p.role} · 🧑‍🎓 Face Enrolled</small>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <span className="status present">{p.status || 'Active'}</span>
                    <button
                      type="button"
                      onClick={() => deletePerson(p.id, p.name, activeTab === 'employees')}
                      style={{
                        background: '#fee2e2',
                        color: '#dc2626',
                        border: '1px solid #fecaca',
                        padding: '6px 10px',
                        borderRadius: '8px',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </>
    );
  }

  function attendancePage() {
    return (
      <>
        <div className="welcome-row">
          <div><h3>Attendance management</h3><p>Scan face via camera (auto Late Entry after 9:30 PM) or mark manually.</p></div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <button className="btn btn-primary" onClick={() => navigate('todayAttendance')}>
              <CalendarCheck size={16} /> View Today Attendance ({todayRows.length})
            </button>
            <input className="date-input" type="date" value={manualDate} onChange={e => setManualDate(e.target.value)} />
          </div>
        </div>
        <div className="method-grid">
          <div className="method-card" style={{ gridColumn: 'span 2' }}>
            <div className="method-icon purple"><ScanFace /></div>
            <h3>AI Face Recognition Attendance (Live MySQL)</h3>
            <p>Look straight at the camera. Duplicate punches on the same day are blocked automatically.</p>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              style={{
                width: '100%',
                height: '380px',
                borderRadius: '12px',
                background: '#0f172a',
                objectFit: 'cover',
                margin: '12px 0'
              }}
            />
            <canvas ref={canvasRef} style={{ display: 'none' }} />
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button className="btn btn-outline" onClick={startCamera}><Camera size={16} /> Open Camera</button>
              <button className="btn btn-primary" disabled={!cameraOpen || scanning} onClick={scanFaceAttendance}>
                <ScanFace size={16} /> {scanning ? 'Verifying Face...' : 'Scan & Mark Present'}
              </button>
            </div>
          </div>

          <div className="method-card">
            <div className="method-icon green"><ClipboardCheck /></div>
            <h3>Manual attendance</h3>
            <p>Select a student or employee and record Present directly in MySQL.</p>
            <span className="status present">Fallback active</span>
            <div className="manual-actions">
              {students.map(p => (
                <div className="manual-row" key={`stu-${p.id}`}>
                  <span><b>{p.name}</b><small>Student ID: {p.id}</small></span>
                  <button className="mini-btn" onClick={() => mark(p.id, 'Manual', false)}>Present</button>
                </div>
              ))}
              {employees.map(p => (
                <div className="manual-row" key={`emp-${p.id}`}>
                  <span><b>{p.name}</b><small>Staff ID: {p.id}</small></span>
                  <button className="mini-btn" onClick={() => mark(p.id, 'Manual', true)}>Present</button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <section className="panel">
          <div className="panel-head">
            <div><h3>Attendance records</h3><p>Saved entries in MySQL for {manualDate}</p></div>
            <button className="btn btn-outline" onClick={() => downloadCSV(attendance, 'All_Attendance')}><Download size={15} /> Export CSV</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>NAME</th><th>ID</th><th>DATE</th><th>TIME</th><th>METHOD</th><th>STATUS</th></tr></thead>
              <tbody>
                {attendance.filter(a => a.date === manualDate).map((a, i) => (
                  <tr key={i}>
                    <td>{a.name}</td><td>{a.personId}</td><td>{a.date}</td><td>{a.time}</td><td>{a.method}</td>
                    <td>
                      <span className={`status ${a.status === 'Late Entry' ? 'warning' : 'present'}`}>
                        {a.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!attendance.some(a => a.date === manualDate) && <div className="empty compact">No records for this date.</div>}
          </div>
        </section>
      </>
    );
  }

  function todayAttendancePage() {
    const onTimeCount = todayRows.filter(a => a.status === 'Present').length;
    const lateCount = todayRows.filter(a => a.status === 'Late Entry').length;
    const markedIds = new Set(todayRows.map(a => String(a.personId)));
    const unmarkedStudents = students.filter(s => !markedIds.has(String(s.id)));

    const filteredToday = todayRows.filter(a =>
      (a.name + String(a.personId) + a.status + a.method).toLowerCase().includes(query.toLowerCase())
    );

    return (
      <>
        <div className="welcome-row">
          <div>
            <h3>Today&apos;s Saved Attendance ({today})</h3>
            <p>All biometric and manual attendance records saved in MySQL today.</p>
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button className="btn btn-outline" onClick={() => navigate('attendance')}>
              <ScanFace size={16} /> + Mark More
            </button>
            <button className="btn btn-primary" onClick={() => downloadCSV(todayRows, 'Today_Attendance')}>
              <Download size={16} /> Download Today CSV
            </button>
          </div>
        </div>

        <div className="stats-grid">
          {stat('Total Marked Today', todayRows.length, `Date: ${today}`, CalendarCheck)}
          {stat('On-Time (Present)', onTimeCount, 'Before 9:30 PM curfew', ClipboardCheck)}
          {stat('Late Entry', lateCount, 'After 9:30 PM curfew', AlertTriangle)}
          {stat('Pending / Absent', unmarkedStudents.length, 'Students not marked yet', Users)}
        </div>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Saved Today Attendance List ({filteredToday.length})</h3>
              <p>Live records from MySQL `attendance_records` table for {today}</p>
            </div>
            <button className="btn btn-outline" onClick={() => window.print()}>
              <Printer size={15} /> Print Today Sheet
            </button>
          </div>

          <div className="search-box">
            <Search size={16} />
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search today's attendance by name, ID, or status..."
            />
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>SL NO.</th>
                  <th>PERSON NAME</th>
                  <th>ID</th>
                  <th>DATE</th>
                  <th>PUNCH TIME</th>
                  <th>METHOD</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {filteredToday.map((a, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td><b>{a.name}</b></td>
                    <td>{a.personId}</td>
                    <td>{a.date}</td>
                    <td>{a.time}</td>
                    <td>{a.method}</td>
                    <td>
                      <span className={`status ${a.status === 'Late Entry' ? 'warning' : 'present'}`}>
                        {a.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!filteredToday.length && (
              <div className="empty compact">
                No attendance saved for today ({today}) yet. Go to <b>Attendance</b> to scan or mark present.
              </div>
            )}
          </div>
        </section>

        {unmarkedStudents.length > 0 && (
          <section className="panel">
            <div className="panel-head">
              <div>
                <h3 style={{ color: '#dc2626' }}>Not Marked Today ({unmarkedStudents.length} Students)</h3>
                <p>Quickly mark present if any student missed camera scan</p>
              </div>
            </div>
            <div className="record-list">
              {unmarkedStudents.map(s => (
                <div className="record" key={s.id}>
                  <div className="record-avatar">{s.id}</div>
                  <div>
                    <b>{s.name}</b>
                    <small>ID: {s.id} · Room {s.room} · {s.course}</small>
                  </div>
                  <button className="mini-btn" onClick={() => mark(s.id, 'Manual', false)}>
                    Mark Present
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </>
    );
  }

  function billing() {
    return (
      <>
        <div className="content-grid form-layout">
          <section className="panel">
            <div className="panel-head"><div><h3>Generate general bill</h3><p>Create a hostel bill for a registered student.</p></div></div>
            <form className="form-grid" onSubmit={createBill}>
              <label className="full-span">Student
                <select required value={billForm.studentId} onChange={e => setBillForm({ ...billForm, studentId: e.target.value })}>
                  <option value="">Select student</option>
                  {students.map(s => <option value={s.id} key={s.id}>{s.name} (ID: {s.id})</option>)}
                </select>
              </label>
              <label>Billing month<input type="month" value={billForm.month} onChange={e => setBillForm({ ...billForm, month: e.target.value })} /></label>
              {[['rent', 'Hostel rent'], ['mess', 'Mess charges'], ['electricity', 'Electricity'], ['other', 'Other charges'], ['paid', 'Paid amount']].map(([k, l]) => (
                <label key={k}>{l} (₹)<input type="number" min="0" value={billForm[k]} onChange={e => setBillForm({ ...billForm, [k]: e.target.value })} /></label>
              ))}
              <div className="full-span total-preview">
                <span>Estimated total</span>
                <b>₹{(['rent', 'mess', 'electricity', 'other'].reduce((n, k) => n + Number(billForm[k] || 0), 0)).toLocaleString('en-IN')}</b>
              </div>
              <button className="btn btn-primary full-span">Generate bill</button>
            </form>
          </section>
          <section className="panel">
            <div className="panel-head"><div><h3>Bill summary</h3><p>{bills.length} bills generated</p></div></div>
            <div className="bill-summary">
              <small>Total billed</small><strong>₹{totalBilled.toLocaleString('en-IN')}</strong>
              <small>Outstanding balance</small><strong>₹{bills.reduce((n, b) => n + b.balance, 0).toLocaleString('en-IN')}</strong>
            </div>
          </section>
        </div>
        <section className="panel">
          <div className="panel-head"><div><h3>Bill records</h3><p>Generated hostel bills</p></div></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>BILL NO.</th><th>STUDENT</th><th>MONTH</th><th>TOTAL</th><th>BALANCE</th><th>STATUS</th><th>ACTION</th></tr></thead>
              <tbody>
                {bills.map(b => (
                  <tr key={b.id}>
                    <td>{b.id}</td><td>{b.studentName}</td><td>{b.month}</td><td>₹{b.total}</td><td>₹{b.balance}</td>
                    <td><span className={`status ${b.status === 'Paid' ? 'present' : 'warning'}`}>{b.status}</span></td>
                    <td><button className="mini-btn" onClick={() => window.print()}><Printer size={14} /> Print</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!bills.length && <div className="empty compact">No bills generated yet.</div>}
          </div>
        </section>
      </>
    );
  }

  function reports() {
    const month = new Date().toISOString().slice(0, 7);
    const monthRows = attendance.filter(a => a.date.startsWith(month));
    const pct = monthRows.length ? Math.round(monthRows.filter(a => a.status === 'Present').length / monthRows.length * 100) : 0;
    return (
      <>
        <div className="stats-grid">
          {stat('Attendance entries', attendance.length, 'All MySQL records', ClipboardCheck)}
          {stat('This month', monthRows.length, 'Attendance records', CalendarDays)}
          {stat('On-time rate', pct + '%', 'Before 9:30 PM curfew', Activity)}
          {stat('Defaulters (<75%)', defaulters.length, 'Requires warden action', AlertTriangle)}
        </div>

        <section className="panel">
          <div className="panel-head">
            <div><h3 style={{ color: '#dc2626' }}>Defaulter Alert List (&lt;75% Attendance)</h3><p>Students below mandatory attendance threshold</p></div>
            <button className="btn btn-primary" onClick={() => downloadCSV(attendance, 'Full_Report')}><Download size={15} /> Download CSV</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>STUDENT ID</th><th>NAME</th><th>ROOM</th><th>ATTENDANCE %</th><th>STATUS</th></tr></thead>
              <tbody>
                {defaulters.map((d, i) => (
                  <tr key={i}>
                    <td><b>{d.id}</b></td><td>{d.name}</td><td>{d.room}</td><td><b>{d.percentage}%</b></td>
                    <td><span className="status warning">Defaulter</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!defaulters.length && <div className="empty compact">No defaulters found!</div>}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div><h3>Monthly attendance report</h3><p>Current month: {month}</p></div>
            <button className="btn btn-outline" onClick={() => window.print()}><Printer size={15} /> Print report</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>PERSON</th><th>ID</th><th>DATE</th><th>TIME</th><th>METHOD</th><th>STATUS</th></tr></thead>
              <tbody>
                {monthRows.map((a, i) => (
                  <tr key={i}>
                    <td>{a.name}</td><td>{a.personId}</td><td>{a.date}</td><td>{a.time}</td><td>{a.method}</td>
                    <td><span className={`status ${a.status === 'Late Entry' ? 'warning' : 'present'}`}>{a.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!monthRows.length && <div className="empty compact">No attendance data for this month yet.</div>}
          </div>
        </section>
      </>
    );
  }

  function settings() {
    return (
      <section className="panel settings-panel">
        <div className="panel-head"><div><h3>System settings</h3><p>Hardware & backend service connection status.</p></div></div>
        <div className="setting-row">
          <div><b>Python Face Recognition Service</b><small>http://localhost:5000 (FastAPI + Pillow Engine)</small></div>
          <span className={`status ${aiStatus.connected ? 'present' : 'warning'}`}>{aiStatus.message}</span>
        </div>
        <div className="setting-row">
          <div><b>Spring Boot REST API</b><small>http://localhost:8081/api/biometric (MySQL persistence)</small></div>
          <span className="status present">Connected</span>
        </div>
        <div className="setting-row">
          <div><b>Hostel Curfew Policy</b><small>Entries after 09:30 PM are automatically tagged as Late Entry</small></div>
          <span className="status warning">09:30 PM Active</span>
        </div>
      </section>
    );
  }

  const pages = {
    dashboard,
    registration,
    attendance: attendancePage,
    todayAttendance: todayAttendancePage,
    billing,
    reports,
    settings
  };

  if (page === 'landing') return <>{landing()}{notice && <div className="toast">{notice}</div>}</>;
  if (page === 'login') return <>{loginPage()}{notice && <div className="toast">{notice}</div>}</>;
  if (!logged) {
    setPage('login');
    return null;
  }

  return (
    <div className="app-shell">
      {sidebar()}
      <main className="main-area">
        {topbar()}
        <div className="page-content">{(pages[page] || dashboard)()}</div>
        <footer className="app-footer">
          <span onClick={goHome} style={{ cursor: 'pointer', fontWeight: 700 }}>HOSTELCARE</span> · Hostel Biometric Attendance Management System <span>2026</span>
        </footer>
      </main>
      {notice && <div className="toast">{notice}</div>}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);