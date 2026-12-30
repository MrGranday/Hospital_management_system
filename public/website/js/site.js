(() => {
  "use strict";

  const workflowData = {
    register: {
      kicker: "Reception desk",
      title: "Find the patient. Open the visit.",
      text: "Search by name, phone, or patient ID first. Register only when the person is new. The next MRN and appointment token are issued automatically.",
      list: ["Patient found: Ahmad · P-1001", "Appointment token 1 created", "Invoice B-1001 waits at the cashier"],
      demoTitle: "Patient search",
      demoTag: "Reception",
      demo: `
        <div class="input-mock"><span>Search name, phone or MRN</span><b>Ahmad</b></div>
        <div class="result-mock">
          <span class="avatar avatar-small">A</span>
          <div><strong>Ahmad · P-1001</strong><small>Karte 4, Kabul · 0700200001</small></div>
          <span class="status status-green">Found</span>
        </div>
        <div class="result-mock">
          <span class="avatar avatar-small avatar-outline">+</span>
          <div><strong>Register new patient</strong><small>Next MRN: P-1004</small></div>
        </div>`,
    },
    doctor: {
      kicker: "Doctor OPD",
      title: "The visit is paid. The doctor sees it.",
      text: "The doctor's queue only shows patients whose consultation is cleared. Notes, diagnoses, lab orders, and prescriptions stay on the same visit.",
      list: ["Ahmad · token 1 in the OPD queue", "CBC ordered for the lab", "Prescription with 3 items written"],
      demoTitle: "OPD visit",
      demoTag: "Doctor",
      demo: `
        <div class="result-mock">
          <span class="avatar avatar-small">A</span>
          <div><strong>Ahmad · P-1001</strong><small>Token 1 · consultation paid</small></div>
          <span class="status status-teal">In room</span>
        </div>
        <div class="input-mock"><span>Diagnosis</span><b>Fever · 2 days</b></div>
        <div class="input-mock"><span>Orders</span><b>Lab + prescription</b></div>`,
    },
    cashier: {
      kicker: "Cashier desk",
      title: "Every payment has a receipt.",
      text: "The cashier takes full or partial payments, prints a receipt, and shows the balance. Cash, expenses, and medicine purchases are recorded once and never edited away.",
      list: ["Bill B-1001 · appointment fee", "Partial payment 500 AFN recorded", "Receipt printed · balance visible"],
      demoTitle: "Payment receipt",
      demoTag: "Cashier",
      demo: `
        <div class="input-mock"><span>Bill</span><b>B-1001 · 1,650 AFN</b></div>
        <div class="input-mock"><span>Method</span><b>Cash</b></div>
        <div class="result-mock">
          <span class="avatar avatar-small">✓</span>
          <div><strong>Payment recorded</strong><small>800 AFN paid · 850 AFN balance</small></div>
          <span class="status status-amber">Partial</span>
        </div>
        <div class="input-mock"><span>Print</span><b>Receipt · A5</b></div>`,
    },
    ancillary: {
      kicker: "Lab & pharmacy",
      title: "Only paid orders reach the next desk.",
      text: "The lab sees released orders and saves results with a technician and date. Pharmacy hands over items after payment and deducts stock at that moment.",
      list: ["Lab result saved · CBC", "Prescription ready to give", "Stock deducted at handover"],
      demoTitle: "Handover",
      demoTag: "Lab & pharmacy",
      demo: `
        <div class="result-mock">
          <span class="avatar avatar-small">L</span>
          <div><strong>Lab · CBC</strong><small>Result ready · Test Lab Technician</small></div>
          <span class="status status-green">Done</span>
        </div>
        <div class="result-mock">
          <span class="avatar avatar-small">P</span>
          <div><strong>Prescription · 3 items</strong><small>Panadol · Amoxicillin · ORS</small></div>
          <span class="status status-teal">Ready</span>
        </div>
        <div class="input-mock"><span>Stock movement</span><b>Panadol −10</b></div>`,
    },
    ward: {
      kicker: "Ward desk",
      title: "Beds, notes, and discharge stay linked.",
      text: "Admit a patient to a free bed, keep ward notes on the visit, and release the bed only after the stay bill is cleared.",
      list: ["Ahmad admitted · bed B-101", "Ward note added to the visit", "Stay bill paid · bed released"],
      demoTitle: "Bed board",
      demoTag: "Wards",
      demo: `
        <div class="result-mock">
          <span class="avatar avatar-small">B</span>
          <div><strong>B-101 · Ahmad</strong><small>Occupied · stay bill paid</small></div>
          <span class="status status-green">Discharge</span>
        </div>
        <div class="input-mock"><span>B-102</span><b>Free · 1,000 AFN / day</b></div>
        <div class="input-mock"><span>B-103</span><b>Free · 1,000 AFN / day</b></div>`,
    },
  };

  const roleData = {
    receptionist: {
      pages: "2 pages open",
      title: "Patients & Appointments",
      text: "Find or register a patient, book an appointment, print the token and walk-in slip, and see each doctor's queue.",
      sideHead: "Reception desk",
      side1: "Patients",
      side2: "Appointments",
      note: "Short sidebar. No dropdown menus.",
    },
    doctor: {
      pages: "2 pages open",
      title: "OPD & Patient Records",
      text: "See the paid OPD queue, open the visit, write notes and prescriptions, order lab tests, and review past visits.",
      sideHead: "Doctor desk",
      side1: "Doctor OPD",
      side2: "Patients",
      note: "Only paid consultations enter the queue.",
    },
    cashier: {
      pages: "2 pages open",
      title: "Cashier & Receipts",
      text: "Take payments against open bills, print receipts, record refunds with a reason, and see the day's collected total.",
      sideHead: "Cashier desk",
      side1: "Cashier",
      side2: "Billing",
      note: "All money passes through the cashier.",
    },
    pharmacist: {
      pages: "2 pages open",
      title: "Pharmacy & Stock",
      text: "Give paid prescriptions, deduct stock at handover, receive supplier purchases, and check low-stock items.",
      sideHead: "Pharmacy desk",
      side1: "Pharmacy",
      side2: "Medicine stock",
      note: "Stock moves only when items are handed over.",
    },
    lab: {
      pages: "1 page open",
      title: "Lab Work",
      text: "See released lab orders, save results against each test, and print reports with the technician and result date.",
      sideHead: "Lab desk",
      side1: "Lab orders",
      side2: "",
      note: "Results print with a technician and date.",
    },
    ward: {
      pages: "2 pages open",
      title: "Wards & Beds",
      text: "Admit patients to free beds, add ward notes to the visit, track bed days, and discharge once the stay bill is paid.",
      sideHead: "Ward desk",
      side1: "Wards & beds",
      side2: "Inpatients",
      note: "Beds release after the stay bill is cleared.",
    },
    finance: {
      pages: "2 pages open",
      title: "Finance & Reports",
      text: "Review daily income, expenses, medicine purchases, and doctor or department totals. Export reports as CSV.",
      sideHead: "Finance desk",
      side1: "Finance",
      side2: "Reports",
      note: "Income and expenses stay separate.",
    },
    admin: {
      pages: "3 pages open",
      title: "Staff, Settings & Activity",
      text: "Create and manage staff accounts, set hospital defaults, departments, doctors, wards, beds, and review the activity log.",
      sideHead: "Admin desk",
      side1: "Staff",
      side2: "Settings",
      note: "Changes are recorded in the activity log.",
    },
  };

  const menuToggle = document.querySelector(".menu-toggle");
  const mobileMenu = document.getElementById("mobile-menu");

  function setMenu(open) {
    if (!menuToggle || !mobileMenu) return;
    menuToggle.setAttribute("aria-expanded", String(open));
    menuToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    mobileMenu.hidden = !open;
  }

  if (menuToggle && mobileMenu) {
    menuToggle.addEventListener("click", () => {
      setMenu(menuToggle.getAttribute("aria-expanded") !== "true");
    });
    mobileMenu.addEventListener("click", (event) => {
      if (event.target.closest("a")) setMenu(false);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && menuToggle.getAttribute("aria-expanded") === "true") {
        setMenu(false);
        menuToggle.focus();
      }
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 860) setMenu(false);
    });
  }

  function bindTabs(tabs, activate, options = {}) {
    if (!tabs.length) return;
    const panel = document.getElementById(options.panelId);
    const selectedKey = options.selectedKey || "aria-selected";

    function setSelected(tab, focus) {
      tabs.forEach((item) => {
        const isSelected = item === tab;
        item.setAttribute(selectedKey, String(isSelected));
        if (selectedKey === "aria-selected") item.tabIndex = isSelected ? 0 : -1;
      });
      activate(tab, panel);
      if (focus) tab.focus();
    }

    tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => setSelected(tab, false));
      tab.addEventListener("keydown", (event) => {
        let nextIndex = null;
        if (event.key === "ArrowDown" || event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
        if (event.key === "ArrowUp" || event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
        if (event.key === "Home") nextIndex = 0;
        if (event.key === "End") nextIndex = tabs.length - 1;
        if (nextIndex === null) return;
        event.preventDefault();
        setSelected(tabs[nextIndex], true);
      });
    });
  }

  const workflow = document.querySelector("[data-workflow]");
  if (workflow) {
    const tabs = Array.from(workflow.querySelectorAll('[role="tab"][data-step]'));
    const panel = document.getElementById("wf-panel");
    const fields = {
      kicker: workflow.querySelector("[data-wf-kicker]"),
      title: workflow.querySelector("[data-wf-title]"),
      text: workflow.querySelector("[data-wf-text]"),
      list: workflow.querySelector("[data-wf-list]"),
      demoTitle: workflow.querySelector("[data-wf-demo-title]"),
      demoTag: workflow.querySelector("[data-wf-demo-tag]"),
      demo: workflow.querySelector("[data-wf-demo]"),
    };

    bindTabs(tabs, (tab) => {
      const data = workflowData[tab.dataset.step];
      if (!data) return;
      fields.kicker.textContent = data.kicker;
      fields.title.textContent = data.title;
      fields.text.textContent = data.text;
      fields.list.replaceChildren(
        ...data.list.map((item) => {
          const li = document.createElement("li");
          li.textContent = item;
          return li;
        }),
      );
      fields.demoTitle.textContent = data.demoTitle;
      fields.demoTag.textContent = data.demoTag;
      fields.demo.innerHTML = data.demo;
      panel.scrollTop = 0;
    }, { panelId: "wf-panel" });
  }

  const roles = document.querySelector("[data-roles]");
  if (roles) {
    const tabs = Array.from(roles.querySelectorAll('[role="tab"][data-role]'));
    const fields = {
      pages: roles.querySelector("[data-role-pages]"),
      title: roles.querySelector("[data-role-title]"),
      text: roles.querySelector("[data-role-text]"),
      sideHead: roles.querySelector("[data-role-side-head]"),
      side1: roles.querySelector("[data-role-side-1]"),
      side2: roles.querySelector("[data-role-side-2]"),
      note: roles.querySelector("[data-role-note]"),
    };

    bindTabs(tabs, (tab) => {
      const data = roleData[tab.dataset.role];
      if (!data) return;
      fields.pages.textContent = data.pages;
      fields.title.textContent = data.title;
      fields.text.textContent = data.text;
      fields.sideHead.textContent = data.sideHead;
      fields.side1.textContent = data.side1;
      fields.side2.textContent = data.side2;
      fields.side2.hidden = !data.side2;
      fields.note.textContent = data.note;
    }, { panelId: "role-panel" });
  }

  const audit = document.querySelector("[data-audit]");
  if (audit) {
    const search = document.getElementById("audit-search");
    const filters = Array.from(audit.querySelectorAll("[data-audit-filter]"));
    const rows = Array.from(audit.querySelectorAll("[data-module]"));
    const status = document.getElementById("audit-status");
    let activeFilter = "all";

    function applyAuditFilter() {
      const term = (search.value || "").trim().toLowerCase();
      let visible = 0;
      rows.forEach((row) => {
        const matchesModule = activeFilter === "all" || row.dataset.module === activeFilter;
        const haystack = `${row.dataset.search || ""} ${row.textContent}`.toLowerCase();
        const matchesTerm = !term || haystack.includes(term);
        const show = matchesModule && matchesTerm;
        row.hidden = !show;
        if (show) visible += 1;
      });
      const noun = visible === 1 ? "event" : "events";
      status.textContent = visible === 0
        ? "No sample events match this filter."
        : `Showing ${visible} sample ${noun}`;
      if (!status.textContent) status.textContent = "";
    }

    filters.forEach((button) => {
      button.addEventListener("click", () => {
        activeFilter = button.dataset.auditFilter;
        filters.forEach((item) => item.classList.toggle("is-active", item === button));
        applyAuditFilter();
      });
    });
    search.addEventListener("input", applyAuditFilter);
  }

  const revealNodes = Array.from(document.querySelectorAll("[data-reveal]"));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!("IntersectionObserver" in window) || reduceMotion) {
    revealNodes.forEach((node) => node.classList.add("is-visible"));
  } else {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    revealNodes.forEach((node) => observer.observe(node));
  }
})();
