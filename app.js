const state = { mode: "student", page: "dashboard", data: null, user: null };
const $ = (selector) => document.querySelector(selector);
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;",
      })[char],
  );
const api = async (url, options = {}) => {
  const response = await fetch(`/api${url}`, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Something went wrong.");
  return data;
};
const notify = (message) => {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 3000);
};
const formatDate = (date) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });

document.addEventListener("DOMContentLoaded", async () => {
  bindLogin();
  const navigationLabels = [
    "Home",
    "Profile",
    "Attendance",
    "Marks",
    "Time",
    "Faculty",
    "Notices",
    "Materials",
    "Calendar",
    "Results",
    "Settings",
  ];
  document.querySelectorAll("#studentNav .nav-item span").forEach((item, index) => {
    item.textContent = navigationLabels[index] || "";
  });
  $("#menuButton").textContent = "Menu";
  $(".notification-button").firstChild.textContent = "Notifications ";
  $("#logoutButton").firstChild.textContent = "";
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-page]");
    if (button) showPage(button.dataset.page);
  });
  $("#logoutButton").addEventListener("click", logout);
  $("#menuButton").addEventListener("click", () =>
    $(".sidebar").classList.toggle("open"),
  );
  try {
    const session = await api("/auth/me");
    await enterApp(session.user);
  } catch {
    showLogin();
  }
});

function bindLogin() {
  document.querySelectorAll(".login-tab").forEach((tab) =>
    tab.addEventListener("click", () => {
      state.mode = tab.dataset.login;
      document
        .querySelectorAll(".login-tab")
        .forEach((item) => item.classList.toggle("active", item === tab));
      $("#loginTitle").textContent =
        state.mode === "student" ? "Student sign in" : "Admin sign in";
      $("#loginSubtitle").textContent =
        state.mode === "student"
          ? "Access your personal academic workspace."
          : "Manage the Smart College workspace.";
      $("#identityLabel").firstChild.textContent =
        state.mode === "student" ? "Register number" : "Username";
      $("#identityInput").placeholder =
        state.mode === "student" ? "23CSE001" : "admin";
      $("#loginHint").innerHTML =
        state.mode === "student"
          ? "Demo student: <b>23CSE001</b> - <b>student123</b>"
          : "Demo admin: <b>admin</b> - <b>admin123</b>";
      $("#forgotPassword").classList.toggle("hidden", state.mode === "admin");
    }),
  );
  $("#togglePassword").addEventListener("click", () => {
    const input = $("#passwordInput");
    input.type = input.type === "password" ? "text" : "password";
    $("#togglePassword").textContent =
      input.type === "password" ? "Show" : "Hide";
  });
  $("#loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = $("#loginMessage");
    message.textContent = "";
    const endpoint =
      state.mode === "student" ? "/auth/student-login" : "/auth/admin-login";
    try {
      const data = await api(endpoint, {
        method: "POST",
        body: JSON.stringify(
          state.mode === "student"
            ? {
                register_number: $("#identityInput").value,
                password: $("#passwordInput").value,
              }
            : {
                username: $("#identityInput").value,
                password: $("#passwordInput").value,
              },
        ),
      });
      await enterApp(data.user);
    } catch (error) {
      message.textContent = error.message;
    }
  });
  $("#forgotPassword").addEventListener("click", () =>
    notify("Please contact the academic office to reset your password."),
  );
}
function showLogin() {
  $("#loginScreen").classList.remove("hidden");
  $("#appShell").classList.add("hidden");
}
async function enterApp(user) {
  state.user = user;
  $("#loginScreen").classList.add("hidden");
  $("#appShell").classList.remove("hidden");
  if (user.role === "admin") {
    $("#studentNav").innerHTML =
      '<p class="nav-label">Administration</p><button data-page="admin" class="nav-item active"><span></span>Overview</button><button data-page="admin-students" class="nav-item"><span></span>Students</button><button data-page="admin-materials" class="nav-item"><span></span>Study materials</button>';
    document.querySelectorAll("[data-page]").forEach((button) => {
      button.onclick = () => showPage(button.dataset.page);
    });
    await showAdmin("admin");
    return;
  }
  $("#studentNav").innerHTML =
    '<p class="nav-label">Workspace</p><button data-page="dashboard" class="nav-item active"><span>Home</span>Dashboard</button><button data-page="profile" class="nav-item"><span>Profile</span>Profile</button><button data-page="attendance" class="nav-item"><span>Attendance</span>Attendance</button><button data-page="marks" class="nav-item"><span>Marks</span>Marks</button><button data-page="timetable" class="nav-item"><span>Time</span>Timetable</button><p class="nav-label">Discover</p><button data-page="faculty" class="nav-item"><span>Faculty</span>Faculty</button><button data-page="notices" class="nav-item"><span>Notices</span>Notices</button><button data-page="materials" class="nav-item"><span>Materials</span>Materials</button><button data-page="calendar" class="nav-item"><span>Calendar</span>Calendar</button><button data-page="performance" class="nav-item"><span>Results</span>Performance</button><p class="nav-label">Account</p><button data-page="settings" class="nav-item"><span>Settings</span>Settings</button>';
  document.querySelectorAll("#studentNav [data-page]").forEach((button) => {
    button.onclick = () => showPage(button.dataset.page);
  });
  state.data = await api("/student/me");
  const student = state.data.student;
  $("#sidebarName").textContent = student.name;
  $("#sidebarRoll").textContent = student.register_number;
  $("#topName").textContent = student.name.split(" ")[0];
  $("#sidebarPhoto").src = student.profile_photo;
  $("#topPhoto").src = student.profile_photo;
  $("#unreadCount").textContent = state.data.notifications.filter(
    (item) => !item.read_status,
  ).length;
  showPage("dashboard");
}
function showPage(page) {
  state.page = page;
  $(".sidebar").classList.remove("open");
  document
    .querySelectorAll(".nav-item")
    .forEach((item) =>
      item.classList.toggle("active", item.dataset.page === page),
    );
  if (state.user?.role === "admin") return showAdmin(page);
  $("#pageLabel").textContent =
    {
      dashboard: "Dashboard",
      profile: "My profile",
      attendance: "Attendance",
      marks: "Internal marks",
      timetable: "Timetable",
      faculty: "Faculty directory",
      notices: "Notice board",
      materials: "Study materials",
      calendar: "Academic calendar",
      performance: "Performance",
      settings: "Settings",
      notifications: "Notifications",
    }[page] || "Dashboard";
  renderStudentPage();
}
function renderStudentPage() {
  const d = state.data;
  if (!d) return;
  const views = {
    dashboard: renderDashboard,
    profile: renderProfile,
    attendance: renderAttendance,
    marks: renderMarks,
    timetable: renderTimetable,
    faculty: renderFaculty,
    notices: renderNotices,
    materials: renderMaterials,
    calendar: renderCalendar,
    performance: renderPerformance,
    settings: renderSettings,
    notifications: renderNotifications,
  };
  $("#studentContent").innerHTML = (views[state.page] || renderDashboard)();
  $("#adminContent").classList.add("hidden");
  $("#studentContent").classList.remove("hidden");
  if (state.page === "timetable") bindDayTabs();
  if (state.page === "profile") bindProfile();
  if (state.page === "settings") bindPassword();
  if (state.page === "notifications") bindNotifications();
  if (state.page === "faculty") bindFacultySearch();
}
function pageIntro(kicker, title, copy = "") {
  return `<div class="page-intro"><div><p class="eyebrow">${kicker}</p><h1>${title}</h1>${copy ? `<p>${copy}</p>` : ""}</div><div class="date-chip">${new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</div></div>`;
}
function renderDashboard() {
  const { student, attendance, marks, notices, calendar } = state.data;
  const next =
    calendar.find((event) => new Date(event.date) >= new Date()) || calendar[0];
  return (
    pageIntro(
      "MONDAY, AUGUST 19, 2026",
      `Good morning, ${esc(student.name.split(" ")[0])}.`,
      "Your academic pulse, all in one place.",
    ) +
    `<section class="hero-profile"><div class="hero-copy"><span class="status-dot">ONLINE</span><h2>Welcome back, ${esc(student.name.split(" ")[0])} <span></span></h2><p>${esc(student.department)} - Year ${student.year} - Semester ${student.semester} - Section ${student.section}</p><button class="outline-button" data-page="profile">View profile</button></div><img src="${esc(student.profile_photo)}" alt="${esc(student.name)}"></section><div class="metric-grid"><div class="metric-card teal"><small>ATTENDANCE</small><strong>${student.attendance}%</strong><div class="metric-line"><i style="width:${student.attendance}%"></i></div><span>${student.attendance >= 85 ? "Looking good this semester" : "Attendance needs attention"}</span></div><div class="metric-card yellow"><small>AVERAGE INTERNALS</small><strong>${student.average_marks}%</strong><span>Across ${marks.length} active subjects</span></div><div class="metric-card coral"><small>PENDING ASSIGNMENTS</small><strong>2</strong><span>Next deadline - 28 Aug</span></div><div class="metric-card blue"><small>UPCOMING EXAM</small><strong>${next?.title?.replace("Internal Assessment 2", "Internal 2") || "DBMS"}</strong><span>${next ? formatDate(next.date) : "10 Sep"} - Plan ahead</span></div></div><div class="dashboard-columns"><div class="panel"><div class="panel-heading"><div><p class="eyebrow">AT A GLANCE</p><h3>Subject attendance</h3></div><button class="text-button" data-page="attendance">See all</button></div>${attendance
      .slice(0, 4)
      .map(
        (item) =>
          `<div class="progress-row"><div><span>${esc(item.subject_name)}</span><b>${((item.attended_classes / item.total_classes) * 100).toFixed(1)}%</b></div><div class="progress-track"><i class="${item.attended_classes / item.total_classes < 0.82 ? "warning" : ""}" style="width:${(item.attended_classes / item.total_classes) * 100}%"></i></div></div>`,
      )
      .join(
        "",
      )}</div><div class="panel notice-preview"><div class="panel-heading"><div><p class="eyebrow">CAMPUS SIGNALS</p><h3>Latest notices</h3></div><button class="text-button" data-page="notices">View board</button></div>${notices
      .slice(0, 2)
      .map(
        (notice) =>
          `<article><span class="notice-tag ${notice.priority ? "important" : ""}">${esc(notice.category)}</span><h4>${esc(notice.title)}</h4><p>${esc(notice.description)}</p><time>${formatDate(notice.date)}</time></article>`,
      )
      .join("")}</div></div>`
  );
}
function renderProfile() {
  const s = state.data.student;
  return (
    pageIntro(
      "PERSONAL RECORD",
      "My profile",
      "Keep your contact details current.",
    ) +
    `<div class="profile-layout"><section class="profile-card"><div class="profile-cover"></div><div class="profile-main"><img class="profile-avatar" src="${esc(s.profile_photo)}" alt="${esc(s.name)}"><div><h2>${esc(s.name)}</h2><p>${esc(s.department)} - ${esc(s.register_number)}</p></div><span class="verified"> Verified student</span></div><div class="academic-grid"><div><small>Department</small><strong>${esc(s.department)}</strong></div><div><small>Year / semester</small><strong>${s.year} / ${s.semester}</strong></div><div><small>Section</small><strong>${esc(s.section)}</strong></div><div><small>Register number</small><strong>${esc(s.register_number)}</strong></div></div></section><section class="panel form-panel"><div class="panel-heading"><div><p class="eyebrow">CONTACT</p><h3>Edit profile</h3></div></div><form id="profileForm"><label>College email<input name="email" type="email" value="${esc(s.email)}" required></label><label>Phone number<input name="phone" value="${esc(s.phone)}" required></label><div id="profileMessage" class="form-message"></div><button class="primary-button" type="submit">Save changes</button></form></section></div>`
  );
}
function renderAttendance() {
  const a = state.data.attendance;
  return (
    pageIntro(
      "ACADEMIC PULSE",
      "Attendance",
      "A clear view of where you stand in every subject.",
    ) +
    `<div class="summary-band"><div><small>OVERALL ATTENDANCE</small><strong>${state.data.student.attendance}%</strong></div><div class="summary-ring" style="--value:${state.data.student.attendance}%"><span>${state.data.student.attendance}%</span></div><p>${state.data.student.attendance >= 85 ? "You are above the recommended 85% threshold." : "You are below the recommended 85% threshold."}</p></div><section class="table-panel"><div class="panel-heading"><h3>Subject breakdown</h3><span class="table-note">Updated today</span></div><div class="responsive-table"><table><thead><tr><th>Subject</th><th>Attended</th><th>Total classes</th><th>Percentage</th><th>Status</th></tr></thead><tbody>${a
      .map((item) => {
        const percentage = (item.attended_classes / item.total_classes) * 100;
        const low = percentage < 75;
        const warning = percentage < 85;
        return `<tr><td><strong>${esc(item.subject_name)}</strong><small>${esc(item.code)}</small></td><td>${item.attended_classes}</td><td>${item.total_classes}</td><td><strong>${percentage.toFixed(1)}%</strong></td><td><span class="pill ${low ? "low" : warning ? "warning" : "good"}">${low ? "Low attendance" : warning ? "Warning" : "Good attendance"}</span></td></tr>`;
      })
      .join("")}</tbody></table></div></section>`
  );
}
function renderMarks() {
  const marks = state.data.marks;
  return (
    pageIntro(
      "ASSESSMENT TRACKER",
      "Internal marks",
      "Your running score across the semester.",
    ) +
    `<div class="metric-grid two"><div class="metric-card yellow"><small>OVERALL AVERAGE</small><strong>${state.data.student.average_marks}%</strong><span>Across all internal assessments</span></div><div class="metric-card teal"><small>TOP SUBJECT</small><strong>${esc([...marks].sort((a, b) => b.percentage - a.percentage)[0]?.subject_name || "None")}</strong><span>Keep the momentum going</span></div></div><section class="table-panel"><div class="panel-heading"><h3>Subject-wise marks</h3><span class="table-note">Maximum 50 marks</span></div><div class="responsive-table"><table><thead><tr><th>Subject</th><th>Test 1</th><th>Test 2</th><th>Assignment</th><th>Total</th><th>Percentage</th></tr></thead><tbody>${marks.map((item) => `<tr><td><strong>${esc(item.subject_name)}</strong><small>${esc(item.code)}</small></td><td>${item.test1}/20</td><td>${item.test2}/20</td><td>${item.assignment}/10</td><td><strong>${item.total}/50</strong></td><td><span class="score-label">${item.percentage}%</span></td></tr>`).join("")}</tbody></table></div></section>`
  );
}
function renderTimetable() {
  return (
    pageIntro(
      "WEEKLY RHYTHM",
      "Timetable",
      "Your classes, rooms, and rhythm for the week.",
    ) +
    `<div class="day-tabs">${["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].map((day, i) => `<button class="day-tab ${i === 0 ? "active" : ""}" data-day="${day}">${day.slice(0, 3)}<b>${day.slice(3)}</b></button>`).join("")}</div><section class="schedule-list" id="scheduleList"></section>`
  );
}
function bindDayTabs() {
  document.querySelectorAll(".day-tab").forEach((tab) =>
    tab.addEventListener("click", () => {
      document
        .querySelectorAll(".day-tab")
        .forEach((item) => item.classList.remove("active"));
      tab.classList.add("active");
      renderSchedule(tab.dataset.day);
    }),
  );
  renderSchedule("Monday");
}
function renderSchedule(day) {
  const rows = state.data.timetable.filter((item) => item.day === day);
  $("#scheduleList").innerHTML = rows
    .map(
      (item, index) =>
        `<div class="schedule-row"><time>${esc(item.time)}</time><span class="schedule-index">0${index + 1}</span><div><strong>${esc(item.subject)}</strong><p>${esc(item.classroom)}${item.faculty_name ? ` - ${esc(item.faculty_name)}` : ""}</p></div><span class="schedule-type">${item.subject.includes("Lab") ? "PRACTICAL" : "LECTURE"}</span></div>`,
    )
    .join("");
}
function renderFaculty() {
  return (
    pageIntro(
      "PEOPLE ON CAMPUS",
      "Faculty directory",
      "Find the right person for your next question.",
    ) +
    `<div class="search-bar"><span>Search</span><input id="facultySearch" placeholder="Search by name or subject"></div><div class="faculty-grid" id="facultyGrid">${state.data.faculty.map((person) => facultyCard(person)).join("")}</div>`
  );
}
function bindFacultySearch() {
  $("#facultySearch").addEventListener("input", (event) => {
    const query = event.target.value.toLowerCase();
    $("#facultyGrid").innerHTML =
      state.data.faculty
        .filter((person) =>
          `${person.name} ${person.subject} ${person.department}`
            .toLowerCase()
            .includes(query),
        )
        .map(facultyCard)
        .join("") || '<p class="table-note">No faculty found.</p>';
  });
}
function facultyCard(person) {
  return `<article class="faculty-card"><img src="${esc(person.profile_photo)}" alt="${esc(person.name)}"><div><span>${esc(person.department)}</span><h3>${esc(person.name)}</h3><p>${esc(person.subject)}</p><a href="mailto:${esc(person.email)}">${esc(person.email)}</a><small>${esc(person.contact)}</small></div></article>`;
}
function renderNotices() {
  return (
    pageIntro(
      "CAMPUS SIGNALS",
      "Notice board",
      "The latest from your department and campus.",
    ) +
    `<div class="filter-row"><button class="filter active">All notices</button><button class="filter">Internal exams</button><button class="filter">Events</button><button class="filter">Workshops</button></div><div class="notice-list">${state.data.notices.map((notice) => `<article class="notice-card ${notice.priority ? "important" : ""}"><div class="notice-symbol">${notice.priority ? "Important" : "Notice"}</div><div><div class="notice-meta"><span>${esc(notice.category)}</span><time>${formatDate(notice.date)}</time>${notice.priority ? "<b>IMPORTANT</b>" : ""}</div><h3>${esc(notice.title)}</h3><p>${esc(notice.description)}</p></div></article>`).join("")}</div>`
  );
}
function renderMaterials() {
  if (!state.data.materials.length) {
    return pageIntro(
      "RESOURCE LIBRARY",
      "Study materials",
      "No materials are available for your department and semester yet.",
    ) + '<section class="panel empty-state"><h3>No study materials yet</h3><p>Ask an administrator to upload notes, question papers, or presentations for CSE Semester 5.</p></section>';
  }
  const groups = [...new Set(state.data.materials.map((item) => item.subject))];
  return (
    pageIntro(
      "RESOURCE LIBRARY",
      "Study materials",
      "Everything you need, organized by the way you learn.",
    ) +
    `<div class="material-path"><span>${esc(state.data.student.department)}</span><b>/</b><span>Semester ${state.data.student.semester}</span></div><div class="material-grid">${groups
      .map(
        (subject) =>
          `<section class="material-group"><div class="material-group-title"><span>Subject</span><div><h3>${esc(subject)}</h3><p>${state.data.materials.filter((item) => item.subject === subject).length} resources available</p></div></div>${state.data.materials
            .filter((item) => item.subject === subject)
            .map(
              (item) =>
                `<article class="material-item"><span class="file-icon">${item.material_type === "ppt" ? "PPT" : "FILE"}</span><div><strong>${esc(item.title)}</strong><small>${esc(item.unit)} - ${esc(item.material_type)}</small></div>${item.file ? `<a class="text-button material-action" href="${esc(item.file)}" target="_blank" rel="noopener">View</a>` : '<button class="text-button material-action" onclick="notify(\'This material has no file attached yet.\')">View</button>'}</article>`,
            )
            .join("")}</section>`,
      )
      .join("")}</div>`
  );
}
function renderCalendar() {
  return (
    pageIntro(
      "TERM PLAN",
      "Academic calendar",
      "A steady view of important dates ahead.",
    ) +
    `<div class="calendar-list">${state.data.calendar.map((event) => `<article class="calendar-event"><time><b>${new Date(`${event.date}T00:00:00`).getDate()}</b><span>${new Date(`${event.date}T00:00:00`).toLocaleDateString("en-IN", { month: "short" })}</span></time><div><span class="event-type ${event.event_type}">${esc(event.event_type)}</span><h3>${esc(event.title)}</h3><p>${esc(event.description)}</p></div></article>`).join("")}</div>`
  );
}
function renderPerformance() {
  const a = state.data.attendance;
  const m = state.data.marks;
  return (
    pageIntro(
      "THE BIG PICTURE",
      "Performance",
      "Patterns worth noticing across your semester.",
    ) +
    `<div class="performance-grid"><section class="panel chart-panel"><div class="panel-heading"><div><p class="eyebrow">SUBJECT VIEW</p><h3>Attendance vs marks</h3></div></div>${a
      .map((item) => {
        const mark = m.find((row) => row.subject_id === item.subject_id);
        return `<div class="comparison-row"><div><strong>${esc(item.subject_name.split(" ")[0])}</strong><span>${((item.attended_classes / item.total_classes) * 100).toFixed(0)}%</span></div><div class="comparison-bars"><i style="width:${(item.attended_classes / item.total_classes) * 100}%"></i><b style="width:${mark?.percentage || 0}%"></b></div><small><em></em> Attendance <b></b> Marks</small></div>`;
      })
      .join(
        "",
      )}</section><section class="performance-score"><p class="eyebrow">SEMESTER SCORE</p><strong>${state.data.student.average_marks}%</strong><div class="score-circle">A Grade</div><p>Strong consistency. Focus on lifting your lowest subject by the next review.</p></section></div>`
  );
}
function renderNotifications() {
  const list = state.data.notifications;
  return (
    pageIntro(
      "STAY IN THE LOOP",
      "Notifications",
      "A small inbox for the things that need your attention.",
    ) +
    `<section class="notice-list notification-list"><div class="panel-heading"><h3>${list.filter((item) => !item.read_status).length} unread updates</h3><button id="markRead" class="text-button">Mark all as read</button></div>${list.map((item) => `<article class="notification-row ${item.read_status ? "" : "unread"}"><span>Update</span><div><strong>${esc(item.title)}</strong><p>${esc(item.message)}</p><time>${new Date(item.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</time></div></article>`).join("")}</section>`
  );
}
function renderSettings() {
  return (
    pageIntro("ACCOUNT", "Settings", "Manage your access and preferences.") +
    `<div class="settings-grid"><section class="panel form-panel"><p class="eyebrow">SECURITY</p><h3>Change password</h3><form id="passwordForm"><label>Current password<input name="current_password" type="password" required></label><label>New password<input name="new_password" type="password" minlength="6" required></label><div id="passwordMessage" class="form-message"></div><button class="primary-button" type="submit">Update password</button></form></section><section class="panel settings-note"><span class="large-symbol">Privacy</span><h3>Your data stays personal.</h3><p>Every student view is loaded through your authenticated session. Your register number is never used as a public data key.</p></section></div>`
  );
}
function bindProfile() {
  $("#profileForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const data = await api("/student/me/profile", {
        method: "PUT",
        body: JSON.stringify(Object.fromEntries(new FormData(event.target))),
      });
      state.data.student = data.user;
      notify("Profile updated.");
      renderStudentPage();
    } catch (error) {
      $("#profileMessage").textContent = error.message;
    }
  });
}
function bindPassword() {
  $("#passwordForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      await api("/student/me/password", {
        method: "PUT",
        body: JSON.stringify(Object.fromEntries(new FormData(event.target))),
      });
      notify("Password changed successfully.");
      event.target.reset();
    } catch (error) {
      $("#passwordMessage").textContent = error.message;
    }
  });
}
function bindNotifications() {
  $("#markRead").addEventListener("click", async () => {
    await api("/student/me/notifications/read", { method: "POST" });
    state.data.notifications.forEach((item) => {
      item.read_status = 1;
    });
    $("#unreadCount").textContent = "0";
    renderStudentPage();
  });
}

async function showAdmin(page) {
  $("#studentContent").classList.add("hidden");
  $("#adminContent").classList.remove("hidden");
  $("#pageLabel").textContent =
    page === "admin-students"
      ? "Student management"
      : page === "admin-materials"
        ? "Study materials"
        : "Admin overview";
  if (page === "admin-students") {
    const data = await api("/admin/students");
    $("#adminContent").innerHTML =
      pageIntro(
        "ADMINISTRATION",
        "Student management",
        "Add, review, and maintain student records.",
      ) +
      `<section class="table-panel"><div class="panel-heading"><h3>All students</h3><button id="addStudent" class="primary-button">Add student</button></div><div class="responsive-table"><table><thead><tr><th>Student</th><th>Register number</th><th>Department</th><th>Contact</th><th>Action</th></tr></thead><tbody>${data.students.map((student) => `<tr><td><strong>${esc(student.name)}</strong><small>${student.year} - Semester ${student.semester}</small></td><td>${esc(student.register_number)}</td><td>${esc(student.department)} - ${esc(student.section)}</td><td>${esc(student.email)}<small>${esc(student.phone)}</small></td><td><button class="table-action" onclick="deleteStudent(${student.student_id})">Delete</button></td></tr>`).join("")}</tbody></table></div></section>`;
    $("#addStudent").onclick = () => openStudentForm();
  } else if (page === "admin-materials") {
    const data = await api("/admin/materials");
    const materials = data.materials || [];
    $("#adminContent").innerHTML =
      pageIntro(
        "ADMINISTRATION",
        "Study materials",
        "Upload notes and resources for students to view.",
      ) +
      `<section class="panel form-panel material-upload-panel"><div class="panel-heading"><div><p class="eyebrow">RESOURCE LIBRARY</p><h3>Upload study material</h3></div></div><form id="materialForm"><div class="form-grid"><label>Department<input name="department" value="CSE" required></label><label>Semester<input name="semester" type="number" min="1" max="8" value="5" required></label><label>Subject<input name="subject" placeholder="Database Systems" required></label><label>Unit<input name="unit" placeholder="Unit 1" required></label><label>Title<input name="title" placeholder="Relational Model Notes" required></label><label>Material type<select name="material_type"><option value="notes">Notes</option><option value="pdf">PDF</option><option value="ppt">Presentation</option><option value="question-paper">Question paper</option></select></label></div><label>Choose file<input name="upload" type="file" accept=".pdf,.ppt,.pptx,.doc,.docx,.txt" required></label><div id="materialMessage" class="form-message"></div><button class="primary-button" type="submit">Upload material</button></form></section><section class="table-panel"><div class="panel-heading"><h3>Uploaded materials</h3><span class="table-note">${materials.length} resources</span></div><div class="responsive-table"><table><thead><tr><th>Title</th><th>Subject</th><th>Unit</th><th>Department</th></tr></thead><tbody>${materials.map((item) => `<tr><td><strong>${esc(item.title)}</strong><small>${esc(item.material_type)}</small></td><td>${esc(item.subject)}</td><td>${esc(item.unit)}</td><td>${esc(item.department)} - Semester ${item.semester}</td></tr>`).join("") || '<tr><td colspan="4">No materials uploaded yet.</td></tr>'}</tbody></table></div></section>`;
    bindMaterialUpload();
  } else {
    const summary = await api("/admin/summary");
    $("#adminContent").innerHTML =
      pageIntro(
        "ADMINISTRATION",
        "Good morning, Admin.",
        "A live overview of the academic workspace.",
      ) +
      `<div class="metric-grid"><div class="metric-card teal"><small>STUDENTS</small><strong>${summary.students}</strong><span>Active records</span></div><div class="metric-card yellow"><small>FACULTY</small><strong>${summary.faculty}</strong><span>Directory profiles</span></div><div class="metric-card coral"><small>NOTICES</small><strong>${summary.notices}</strong><span>Published updates</span></div><div class="metric-card blue"><small>MATERIALS</small><strong>${summary.materials}</strong><span>Library resources</span></div></div><section class="panel admin-callout"><p class="eyebrow">QUICK ACTION</p><h3>Student records are ready to manage.</h3><button class="primary-button" data-page="admin-students">Open student management</button></section>`;
  }
}
function bindMaterialUpload() {
  $("#materialForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = $("#materialMessage");
    const form = new FormData(event.target);
    const file = form.get("upload");
    if (!file || !file.size) {
      message.textContent = "Choose a file to upload.";
      return;
    }
    if (file.size > 1400000) {
      message.textContent = "Please choose a file smaller than 1.4 MB.";
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await api("/admin/materials", {
          method: "POST",
          body: JSON.stringify({
            department: form.get("department"),
            semester: form.get("semester"),
            subject: form.get("subject"),
            unit: form.get("unit"),
            title: form.get("title"),
            material_type: form.get("material_type"),
            file: reader.result,
          }),
        });
        notify("Study material uploaded.");
        showAdmin("admin-materials");
      } catch (error) {
        message.textContent = error.message;
      }
    };
    reader.readAsDataURL(file);
  });
}
function openStudentForm() {
  const name = prompt("Student name");
  const register = prompt("Register number");
  const email = prompt("College email");
  if (!name || !register || !email) return;
  api("/admin/students", {
    method: "POST",
    body: JSON.stringify({
      name,
      register_number: register,
      email,
      password: "student123",
      department: "CSE",
      year: 3,
      semester: 5,
      section: "A",
      phone: "",
    }),
  })
    .then(() => {
      notify("Student added.");
      showAdmin("admin-students");
    })
    .catch((error) => notify(error.message));
}
window.deleteStudent = async (id) => {
  if (!confirm("Delete this student record?")) return;
  try {
    await api(`/admin/students/${id}`, { method: "DELETE" });
    notify("Student deleted.");
    showAdmin("admin-students");
  } catch (error) {
    notify(error.message);
  }
};
async function logout() {
  await api("/auth/logout", { method: "POST" }).catch(() => {});
  state.user = null;
  state.data = null;
  showLogin();
  $("#loginForm").reset();
}
window.showPage = showPage;
window.notify = notify;
