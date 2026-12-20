
import { useTranslation } from "react-i18next";
import "./App.css";
import { useState, useEffect } from "react";
import Chatbot from "./components/Chatbot";
import Auth from "./components/Auth";
import ReportForm from "./components/ReportForm";
import { auth, db } from "./firebase";
import { signOut } from "firebase/auth";
import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  getDoc,
  updateDoc
} from "firebase/firestore";

function App() {
  const { t, i18n } = useTranslation();

  const changeLanguage = (language) => {
    i18n.changeLanguage(language);
  };

  const [showReport, setShowReport] = useState(false);
  const [showRoles, setShowRoles] = useState(false);
  const [showAuth, setShowAuth] = useState(false);

  const [user, setUser] = useState(null);
  const [userRole, setUserRole] = useState("citizen");
  const [department, setDepartment] = useState("");

  const [reports, setReports] = useState([]);
  const [officers, setOfficers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState(Date.now());

  // Update current time every minute for SLA calculations
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(Date.now());
    }, 60000);

    return () => clearInterval(timer);
  }, []);

  // Login and load the user's role
  async function handleLogin(loggedInUser) {
    try {
      const userRef = doc(db, "users", loggedInUser.uid);
      const userSnap = await getDoc(userRef);

      if (userSnap.exists()) {
        const profile = userSnap.data();

        const role = (profile.role || "citizen")
          .trim()
          .toLowerCase();

        if (!["citizen", "officer", "admin"].includes(role)) {
          alert("Invalid account role. Contact the administrator.");
          return;
        }

        setUserRole(role);
        setDepartment(profile.department || "");
      } else {
        setUserRole("citizen");
        setDepartment("");
      }

      setUser(loggedInUser);
      setShowAuth(false);

    } catch (error) {
      console.error("Login error:", error);
      alert("Unable to load account: " + error.message);
    }
  }

  // Load complaints based on account role
  useEffect(() => {
    if (!user) {
      setReports([]);
      return;
    }

    setLoading(true);

    let q;

    if (userRole === "admin") {
      q = query(collection(db, "reports"));

    } else if (userRole === "officer") {
      if (!department) {
        setReports([]);
        setLoading(false);
        return;
      }

      q = query(
        collection(db, "reports"),
        where("department", "==", department)
      );

    } else {
      q = query(
        collection(db, "reports"),
        where("userId", "==", user.uid)
      );
    }

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const data = snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data()
        }));

        data.sort((a, b) => {
          const dateA = a.createdAt?.toMillis?.() || 0;
          const dateB = b.createdAt?.toMillis?.() || 0;
          return dateB - dateA;
        });

        setReports(data);
        setLoading(false);
      },
      (error) => {
        console.error(error);
        setLoading(false);
        alert("Unable to load reports: " + error.message);
      }
    );

    return () => unsubscribe();
  }, [user, userRole, department]);

  // Load officer profiles only for Admin
  useEffect(() => {
    if (!user || userRole !== "admin") {
      setOfficers([]);
      return;
    }

    const officersQuery = query(
      collection(db, "users"),
      where("role", "==", "officer")
    );

    const unsubscribe = onSnapshot(
      officersQuery,
      (snapshot) => {
        const data = snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data()
        }));

        setOfficers(data);
      },
      (error) => {
        console.error("Officer loading error:", error);
        alert("Unable to load officers: " + error.message);
      }
    );

    return () => unsubscribe();
  }, [user, userRole]);

  // Logout
  async function logout() {
    await signOut(auth);

    setUser(null);
    setUserRole("citizen");
    setDepartment("");
    setReports([]);
    setOfficers([]);
    setShowReport(false);
  }

  // Update complaint status
  async function updateStatus(reportId, newStatus) {
    try {
      await updateDoc(doc(db, "reports", reportId), {
        status: newStatus
      });

      alert("Complaint status updated!");
    } catch (error) {
      alert("Status update failed: " + error.message);
    }
  }

  // SLA status
  function getSlaStatus(report) {
    if (report.status === "Closed") {
      return "Closed";
    }

    if (!report.deadlineAt) {
      return "No Deadline";
    }

    const deadline = report.deadlineAt.toMillis();

    return currentTime > deadline ? "Overdue" : "Within SLA";
  }

  // Remaining time
  function getRemainingTime(report) {
    if (!report.deadlineAt) {
      return "Deadline unavailable";
    }

    if (report.status === "Closed") {
      return "Complaint closed";
    }

    const difference = report.deadlineAt.toMillis() - currentTime;

    if (difference <= 0) {
      return "Overdue";
    }

    const hours = Math.floor(difference / (1000 * 60 * 60));
    const minutes = Math.floor(
      (difference % (1000 * 60 * 60)) / (1000 * 60)
    );

    return `${hours} hours ${minutes} minutes remaining`;
  }

  // Format deadline
  function formatDeadline(report) {
    if (!report.deadlineAt) {
      return "Not available";
    }

    return report.deadlineAt.toDate().toLocaleString("en-IN");
  }

  // Format submitted date
  function formatSubmittedAt(report) {
    if (!report.createdAt) {
      return "Not available";
    }

    return report.createdAt.toDate().toLocaleString("en-IN");
  }

  // Export complaints to CSV
  function exportReportsToCSV() {
    if (reports.length === 0) {
      alert("No complaints available to export.");
      return;
    }

    const headers = [
      "Report ID",
      "Citizen Email",
      "Category",
      "Department",
      "Description",
      "Location",
      "Status",
      "Resolution Deadline",
      "SLA Status"
    ];

    const rows = reports.map((report) => [
      report.id,
      report.userEmail || "",
      report.category || "",
      report.department || "",
      report.description || "",
      report.location || "",
      report.status || "",
      formatDeadline(report),
      getSlaStatus(report)
    ]);

    const csvContent = [
      headers,
      ...rows
    ].map((row) =>
      row.map((value) =>
        `"${String(value).replace(/"/g, '""')}"`
      ).join(",")
    ).join("\n");

    const blob = new Blob(
      [csvContent],
      { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "LastMile_Complaints.csv";
    link.click();

    URL.revokeObjectURL(url);
  }

  // Complaint statistics
  const openReports = reports.filter(
    (r) => r.status !== "Closed"
  ).length;

  const closedReports = reports.filter(
    (r) => r.status === "Closed"
  ).length;

  const inProgressReports = reports.filter(
    (r) => r.status === "In Progress"
  ).length;

  const notStartedReports = reports.filter(
    (r) => r.status === "Not Yet Started"
  ).length;

  const overdueReports = reports.filter(
    (r) => getSlaStatus(r) === "Overdue"
  ).length;

  // Department-wise complaint statistics
  const departmentStats = reports.reduce((result, report) => {
    const name = report.department || report.category || "Other";

    if (!result[name]) {
      result[name] = {
        total: 0,
        open: 0,
        closed: 0,
        overdue: 0
      };
    }

    result[name].total += 1;

    if (report.status === "Closed") {
      result[name].closed += 1;
    } else {
      result[name].open += 1;
    }

    if (getSlaStatus(report) === "Overdue") {
      result[name].overdue += 1;
    }

    return result;
  }, {});

  return (
    <div className="app">

      {/* NAVIGATION */}
      <nav className="navbar">
        <a className="logo" href="#home">
          LastMile<span>.</span>
        </a>

        {!user && (
          <div className="nav-links">
            <a href="#home">{t("home")}</a>
            <a href="#about">{t("about")}</a>
            <a href="#how">{t("howItWorks")}</a>
          </div>
        )}

        <div className="language-selector">
          <label htmlFor="language">{t("language")}: </label>

          <select
            id="language"
            value={i18n.language}
            onChange={(e) => changeLanguage(e.target.value)}
          >
            <option value="en">English</option>
            <option value="te">తెలుగు</option>
            <option value="hi">हिन्दी</option>
          </select>
        </div>

        {user ? (
          <button className="login-btn" onClick={logout}>
            {t("logout")}
          </button>
        ) : (
          <button
            className="login-btn"
            onClick={() => setShowRoles(true)}
          >
            {t("login")}
          </button>
        )}
      </nav>

      {/* LOGGED-IN DASHBOARDS */}
      {user ? (
        <section className="dashboard">

          <p className="section-tag">
            {userRole === "admin"
              ? "ADMIN PORTAL"
              : userRole === "officer"
                ? t("officerPortal")
                : t("citizenPortal")}
          </p>

          <h1>
            {userRole === "admin"
              ? "Welcome, Admin!"
              : userRole === "officer"
                ? "Welcome, Officer!"
                : t("welcomeCitizen")}
          </h1>

          <p className="muted">{user.email}</p>

          {/* ================= ADMIN DASHBOARD ================= */}
          {userRole === "admin" ? (

            <>
              <h2>{t("adminOverview")}</h2>

              <div className="report-stats">

                <div className="stat-card">
                  <h3>{reports.length}</h3>
                  <p>{t("totalReports")}</p>
                </div>

                <div className="stat-card">
                  <h3>{openReports}</h3>
                  <p>{t("openReports")}</p>
                </div>

                <div className="stat-card">
                  <h3>{inProgressReports}</h3>
                  <p>{t("inProgress")}</p>
                </div>

                <div className="stat-card">
                  <h3>{closedReports}</h3>
                  <p>{t("closedReports")}</p>
                </div>

                <div className="stat-card">
                  <h3>{officers.length}</h3>
                  <p>{t("registeredOfficers")}</p>
                </div>

                <div className="stat-card">
                  <h3>{notStartedReports}</h3>
                  <p>{t("notStartedReports")}</p>
                </div>

                <div className="stat-card">
                  <h3>{overdueReports}</h3>
                  <p>{t("overdueReports")}</p>
                </div>

              </div>

              {/* DEPARTMENT STATISTICS */}
              <div className="my-reports">
                <h2>{t("departmentStatistics")}</h2>

                {Object.keys(departmentStats).length === 0 ? (
                  <p>{t("noDepartmentData")}</p>
                ) : (
                  Object.entries(departmentStats).map(
                    ([name, stats]) => (
                      <div className="report-item" key={name}>
                        <h3>{name}</h3>

                        <p>{t("totalComplaints")}: {stats.total}</p>
                        <p>{t("openComplaints")}: {stats.open}</p>
                        <p>{t("closedComplaints")}: {stats.closed}</p>
                        <p>{t("overdueComplaints")}: {stats.overdue}</p>
                      </div>
                    )
                  )
                )}
              </div>

              {/* OFFICER MONITORING */}
              <div className="my-reports">
                <h2>{t("officerMonitoring")}</h2>

                {officers.length === 0 ? (
                  <p>{t("noOfficers")}</p>
                ) : (
                  officers.map((officer) => (
                    <div className="report-item" key={officer.id}>
                      <h3>{officer.email || t("officer")}</h3>

                      <p>
                        {t("department")}:{" "}
                        {officer.department || t("notAssigned")}
                      </p>

                      <p>{t("role")}: {officer.role}</p>
                    </div>
                  ))
                )}
              </div>

              {/* ALL COMPLAINTS */}
              <div className="my-reports">
                <h2>{t("allCitizenComplaints")}</h2>

                <button
                  className="primary-btn"
                  onClick={exportReportsToCSV}
                >
                  {t("downloadComplaintsCSV")}
                </button>

                {loading && <p>{t("loadingAllComplaints")}</p>}

                {!loading && reports.length === 0 && (
                  <p>{t("noComplaintsSubmitted")}</p>
                )}

                {reports.map((report) => (
                  <div className="report-item" key={report.id}>
                    <h3>{report.category}</h3>

                    <p>{report.description}</p>

                    <p>
                      <strong>{t("citizen")}:</strong>{" "}
                      {report.userEmail || t("notAvailable")}
                    </p>

                    <p>
                      <strong>{t("department")}:</strong>{" "}
                      {report.department || t("notAssigned")}
                    </p>

                    <p>
                      <strong>{t("location")}:</strong>{" "}
                      {report.location || t("notProvided")}
                    </p>

                    <p>
                      <strong>{t("currentStatus")}:</strong>{" "}
                      {report.status}
                    </p>

                    <p>
                      <strong>{t("resolutionDeadline")}:</strong>{" "}
                      {formatDeadline(report)}
                    </p>

                    <p>
                      <strong>{t("slaStatus")}:</strong>{" "}
                      <span
                        style={{
                          color:
                            getSlaStatus(report) === "Overdue"
                              ? "red"
                              : getSlaStatus(report) === "Closed"
                                ? "green"
                                : "inherit",
                          fontWeight: "bold"
                        }}
                      >
                        {getSlaStatus(report)}
                      </span>
                    </p>

                    <p>
                      <strong>{t("timeRemaining")}:</strong>{" "}
                      {getRemainingTime(report)}
                    </p>

                    <small>
                      {t("reportId")}: {report.id}
                    </small>
                  </div>
                ))}
              </div>
            </>

          ) : userRole === "officer" ? (

            /* ================= OFFICER DASHBOARD ================= */
            <>
              <h2>{t("department")}: {department}</h2>

              <div className="report-stats">

                <div className="stat-card">
                  <h3>{overdueReports}</h3>
                  <p>{t("overdueReports")}</p>
                </div>

                <div className="stat-card">
                  <h3>{reports.length}</h3>
                  <p>{t("assignedReports")}</p>
                </div>

                <div className="stat-card">
                  <h3>{inProgressReports}</h3>
                  <p>{t("inProgress")}</p>
                </div>

                <div className="stat-card">
                  <h3>{closedReports}</h3>
                  <p>{t("closedReports")}</p>
                </div>

              </div>

              <div className="my-reports">
                <h2>{t("departmentComplaints")}</h2>

                {loading && <p>{t("loadingComplaints")}</p>}

                {!loading && reports.length === 0 && (
                  <p>{t("noDepartmentComplaints")}</p>
                )}

                {reports.map((report) => (
                  <div className="report-item" key={report.id}>
                    <h3>{report.category}</h3>

                    <p>{report.description}</p>

                    <p>
                      <strong>{t("citizen")}:</strong>{" "}
                      {report.userEmail}
                    </p>

                    <p>
                      <strong>{t("location")}:</strong>{" "}
                      {report.location || t("notProvided")}
                    </p>

                    <p>
                      <strong>{t("currentStatus")}:</strong>{" "}
                      {report.status}
                    </p>

                    <p>
                      <strong>{t("resolutionDeadline")}:</strong>{" "}
                      {formatDeadline(report)}
                    </p>

                    <p>
                      <strong>{t("slaStatus")}:</strong>{" "}
                      <span
                        style={{
                          color:
                            getSlaStatus(report) === "Overdue"
                              ? "red"
                              : getSlaStatus(report) === "Closed"
                                ? "green"
                                : "inherit",
                          fontWeight: "bold"
                        }}
                      >
                        {getSlaStatus(report)}
                      </span>
                    </p>

                    <p>
                      <strong>{t("timeRemaining")}:</strong>{" "}
                      {getRemainingTime(report)}
                    </p>

                    <label>{t("updateComplaintStatus")}</label>

                    <select
                      value={report.status}
                      onChange={(e) =>
                        updateStatus(report.id, e.target.value)
                      }
                    >
                      <option value="Not Yet Started">
                        {t("notYetStarted")}
                      </option>

                      <option value="In Progress">
                        {t("inProgress")}
                      </option>

                      <option value="Closed">
                        {t("closed")}
                      </option>
                    </select>
                  </div>
                ))}
              </div>
            </>

          ) : (

            /* ================= CITIZEN DASHBOARD ================= */
            <>
              <div className="report-stats">

                <div className="stat-card">
                  <h3>{reports.length}</h3>
                  <p>{t("totalReports")}</p>
                </div>

                <div className="stat-card">
                  <h3>{openReports}</h3>
                  <p>{t("openReports")}</p>
                </div>

                <div className="stat-card">
                  <h3>{inProgressReports}</h3>
                  <p>{t("inProgress")}</p>
                </div>

                <div className="stat-card">
                  <h3>{closedReports}</h3>
                  <p>{t("closedReports")}</p>
                </div>

                <div className="stat-card">
                  <h3>{overdueReports}</h3>
                  <p>{t("overdueReports")}</p>
                </div>

              </div>

              {!showReport ? (
                <button
                  className="primary-btn"
                  onClick={() => setShowReport(true)}
                >
                  + {t("reportIssue")}
                </button>
              ) : (
                <ReportForm
                  user={user}
                  onSubmitted={() => setShowReport(false)}
                />
              )}

              <div className="my-reports">
                <h2>{t("mySubmittedReports")}</h2>

                {loading && <p>{t("loadingReports")}</p>}

                {!loading && reports.length === 0 && (
                  <p>{t("noReports")}</p>
                )}

                {reports.map((report) => {
                  const currentStep =
                    report.status === "Closed" ? 3 :
                    report.status === "In Progress" ? 2 : 1;

                  const slaStatus = getSlaStatus(report);

                  return (
                    <div
                      className="report-item citizen-report-card"
                      key={report.id}
                    >
                      <h3>{report.category}</h3>

                      <p>{report.description}</p>

                      <p>
                        <strong>{t("reportId")}:</strong>{" "}
                        {report.id}
                      </p>

                      <p>
                        <strong>{t("location")}:</strong>{" "}
                        {report.location || t("notProvided")}
                      </p>

                      <p>
                        <strong>{t("submittedOn")}:</strong>{" "}
                        {formatSubmittedAt(report)}
                      </p>

                      <p>
                        <strong>{t("currentStatus")}:</strong>{" "}
                        <span className={`citizen-status status-${currentStep}`}>
                          {report.status}
                        </span>
                      </p>

                      <div className="tracking-section">
                        <h3>{t("complaintProgress")}</h3>

                        <div className="tracking-timeline">

                          <div
                            className={`tracking-step ${currentStep >= 1 ? "active" : ""}`}
                          >
                            <div className="tracking-circle">1</div>
                            <span>{t("submitted")}</span>
                          </div>

                          <div
                            className={`tracking-step ${currentStep >= 2 ? "active" : ""}`}
                          >
                            <div className="tracking-circle">2</div>
                            <span>{t("inProgress")}</span>
                          </div>

                          <div
                            className={`tracking-step ${currentStep >= 3 ? "active" : ""}`}
                          >
                            <div className="tracking-circle">3</div>
                            <span>{t("closed")}</span>
                          </div>

                        </div>
                      </div>

                      <div className="citizen-sla-info">

                        <p>
                          <strong>{t("resolutionDeadline")}:</strong>{" "}
                          {formatDeadline(report)}
                        </p>

                        <p>
                          <strong>{t("slaStatus")}:</strong>{" "}
                          <span
                            className={
                              slaStatus === "Overdue"
                                ? "sla-overdue"
                                : slaStatus === "Closed"
                                  ? "sla-closed"
                                  : slaStatus === "Within SLA"
                                    ? "sla-safe"
                                    : ""
                            }
                          >
                            {slaStatus}
                          </span>
                        </p>

                        <p>
                          <strong>{t("timeRemaining")}:</strong>{" "}
                          {getRemainingTime(report)}
                        </p>

                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

        </section>
      ) : (

        /* ================= HOMEPAGE ================= */
        <>
          <section className="hero" id="home">
            <div className="hero-content">
              <p className="tagline">{t("tagline")}</p>

              <h1>
                {t("heroTitle")}<br />
                <span>{t("heroTitle2")}</span>
              </h1>

              <p className="description">
                {t("description")}
              </p>

              <button
                className="primary-btn"
                onClick={() => setShowRoles(true)}
              >
                {t("reportIssue")} →
              </button>

              <p className="small-text">
                Water · Electricity · Roads · Sanitation · Streetlights
              </p>
            </div>

            <div className="hero-card">
              <div className="card-icon">🏙️</div>

              <h3>{t("communityTitle")}</h3>

              <p>{t("communityDescription")}</p>
            </div>
          </section>

          <section className="about" id="about">
            <p className="section-tag">ABOUT LASTMILE</p>

            <h2>{t("aboutTitle")}</h2>

            <p>{t("aboutDescription")}</p>
          </section>

          <section className="how" id="how">
            <p className="section-tag">SIMPLE PROCESS</p>

            <h2>{t("howTitle")}</h2>

            <div className="steps">

              <div className="step">
                <h3>01. {t("report")}</h3>
                <p>{t("reportDescription")}</p>
              </div>

              <div className="step">
                <h3>02. {t("track")}</h3>
                <p>{t("trackDescription")}</p>
              </div>

              <div className="step">
                <h3>03. {t("resolve")}</h3>
                <p>{t("resolveDescription")}</p>
              </div>

            </div>
          </section>
        </>
      )}

      {/* FOOTER */}
      <footer>
        <h2>LastMile<span>.</span></h2>
        <p>{t("footer")}</p>
      </footer>

      {/* ACCOUNT ROLE SELECTION */}
      {showRoles && (
        <div
          className="modal-backdrop"
          onClick={() => setShowRoles(false)}
        >
          <div
            className="role-card"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="close-btn"
              onClick={() => setShowRoles(false)}
            >
              ×
            </button>

            <h1>{t("welcome")}</h1>

            <p className="muted">
              Select your account type to continue.
            </p>

            <button
              className="role-btn"
              onClick={() => {
                setShowRoles(false);
                setShowAuth(true);
              }}
            >
              👤 Citizen <span>→</span>
            </button>

            <button
              className="role-btn"
              onClick={() => {
                setShowRoles(false);
                setShowAuth(true);
              }}
            >
              🏢 Officer <span>→</span>
            </button>

            <button
              className="role-btn"
              onClick={() => {
                setShowRoles(false);
                setShowAuth(true);
              }}
            >
              🛡️ Admin <span>→</span>
            </button>

          </div>
        </div>
      )}

      {/* LOGIN / REGISTER */}
      {showAuth && (
        <Auth
          onClose={() => setShowAuth(false)}
          onSuccess={handleLogin}
        />
      )}

      {/* CHATBOT */}
      <Chatbot />

    </div>
  );
}

export default App;
