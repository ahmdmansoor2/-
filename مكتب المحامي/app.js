/**
 * App.js - منطق العمل والتحكم لبرنامج إدارة مكتب المحاماة (المحامي الذكي)
 */

// ==========================================================================
// 1. تعريف المتغيرات العامة وقوائم البيانات في الذاكرة (In-Memory State)
// ==========================================================================
let clients = [];
let cases = [];
let sessions = [];
let financials = [];
let tasks = [];
let currentOfficeSettings = {
  lawyerName: 'أ. أحمد منصور',
  lawyerTitle: 'محامٍ ومستشار قانوني',
  lawyerPhone: '01000000000',
  lawyerEmail: 'contact@mansour-law.com',
  lawyerAddress: 'القاهرة، مدينة نصر، شارع الطيران'
};

// التبويب النشط حالياً
let currentView = 'dashboard';
// معرف القضية النشطة حالياً لإدارة مرفقاتها
let activeCaseId = null;
// معرف الموكل النشط حالياً لإدارة مرفقاته وتوكيلاته
let activeClientId = null;

// تصنيفات وحالات النظام الديناميكية
let caseTypes = [];
let caseStatuses = [];
let sessionStatuses = [];


// ==========================================================================
// 2. إعداد وإطلاق التطبيق عند التحميل (Initialization)
// ==========================================================================
document.addEventListener('DOMContentLoaded', async () => {
  setupDateTime();
  setupNavigation();
  setupTheme();
  
  try {
    // 1. الاتصال بقاعدة البيانات
    await dbManager.init();
    
    // 2. تحميل الإعدادات أو حفظ الافتراضية
    await loadSettings();
    await loadClassifications();
    
    // 3. تحميل كافة السجلات من الجداول المحلية
    await refreshAllData();
    
    // 4. بناء لوحة التحكم ومختلف الأقسام
    updateAllViews();
    
    // 5. تهيئة معالجات السحب والإفلات للكانبان
    setupKanbanDragAndDrop();
    
    // 6. تحميل قالب المستندات الأول افتراضياً
    loadDocumentTemplate();
    
    // 7. تحميل ملفات المكتبة القانونية من الخادم
    await loadLibrary();
    
    showToast("مرحباً بك في المحامي الذكي. تم تحميل البيانات بنجاح.", "success");
  } catch (error) {
    console.error("فشل إطلاق التطبيق:", error);
    showToast("حدث خطأ أثناء تحميل قاعدة البيانات المحلية.", "error");
  }
});

// تحديث الساعة والتاريخ المستمر
function setupDateTime() {
  const updateDateTime = () => {
    const now = new Date();
    
    // تنسيق التاريخ باللغة العربية
    const dateOptions = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    document.getElementById('currentDate').innerText = now.toLocaleDateString('ar-EG', dateOptions);
    
    // تنسيق الوقت
    const timeOptions = { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true };
    document.getElementById('currentTime').innerText = now.toLocaleTimeString('ar-EG', timeOptions);
  };
  
  updateDateTime();
  setInterval(updateDateTime, 1000);
}

// تحميل إعدادات المكتب من قاعدة البيانات
async function loadSettings() {
  const lawyerName = await dbManager.getSetting('lawyerName');
  if (!lawyerName) {
    // الحفظ الأول للإعدادات الافتراضية
    await dbManager.setSetting('lawyerName', currentOfficeSettings.lawyerName);
    await dbManager.setSetting('lawyerTitle', currentOfficeSettings.lawyerTitle);
    await dbManager.setSetting('lawyerPhone', currentOfficeSettings.lawyerPhone);
    await dbManager.setSetting('lawyerEmail', currentOfficeSettings.lawyerEmail);
    await dbManager.setSetting('lawyerAddress', currentOfficeSettings.lawyerAddress);
  } else {
    currentOfficeSettings.lawyerName = lawyerName;
    currentOfficeSettings.lawyerTitle = await dbManager.getSetting('lawyerTitle');
    currentOfficeSettings.lawyerPhone = await dbManager.getSetting('lawyerPhone');
    currentOfficeSettings.lawyerEmail = await dbManager.getSetting('lawyerEmail');
    currentOfficeSettings.lawyerAddress = await dbManager.getSetting('lawyerAddress');
  }
  
  // تحديث شعار المحامي (الاسم + الصفة + الحرف الأول) في الهيدر العلوي
  updateHeaderProfile(currentOfficeSettings.lawyerName, currentOfficeSettings.lawyerTitle);
  
  // ملء حقول الإعدادات في تبويب الإعدادات
  document.getElementById('setting-lawyerName').value = currentOfficeSettings.lawyerName;
  document.getElementById('setting-lawyerTitle').value = currentOfficeSettings.lawyerTitle;
  document.getElementById('setting-lawyerPhone').value = currentOfficeSettings.lawyerPhone;
  document.getElementById('setting-lawyerEmail').value = currentOfficeSettings.lawyerEmail;
  document.getElementById('setting-lawyerAddress').value = currentOfficeSettings.lawyerAddress;
}

// تحديث شعار المحامي في الهيدر العلوي (الاسم + الصفة المهنية + الحرف الأول)
function updateHeaderProfile(name, title) {
  const nameEl = document.getElementById('lawyerNameDisplay');
  const titleEl = document.getElementById('lawyerTitleDisplay');
  const avatarEl = document.getElementById('lawyerAvatarDisplay');
  
  if (nameEl) nameEl.innerText = name || 'مكتب المحامي';
  if (titleEl) titleEl.innerText = title || 'محامٍ ومستشار قانوني';
  
  // تحديث الحرف الأول في الصورة الرمزية
  if (avatarEl && name) {
    // استخرج الحرف الأول من الاسم (يدعم العربية والإنجليزية)
    avatarEl.innerText = name.trim().charAt(0) || 'م';
  }
}

// قراءة وتحديث البيانات محلياً من IndexedDB
async function refreshAllData() {
  clients = await dbManager.getAll('clients');
  cases = await dbManager.getAll('cases');
  sessions = await dbManager.getAll('sessions');
  financials = await dbManager.getAll('financials');
  tasks = await dbManager.getAll('tasks');
  
  // مزامنة النسخ الاحتياطي التلقائي الصامت على الخادم
  triggerAutoBackup();
}

// تحديث كافة عناصر الواجهة
function updateAllViews() {
  renderDashboard();
  renderCases();
  renderClients();
  renderSessions();
  renderFinancials();
  renderTasks();
  populateDropdowns();
  renderClassificationSettings();
}

// ==========================================================================
// 3. نظام التنقل والتبديل بين الصفحات (Routing & Nav)
// ==========================================================================
function setupNavigation() {
  const navItems = document.querySelectorAll('.nav-item');
  navItems.forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      
      // إزالة الحالة النشطة من كل العناصر وتفعيل العنصر الحالي
      navItems.forEach(nav => nav.classList.remove('active'));
      item.classList.add('active');
      
      const targetView = item.getAttribute('data-view');
      navigateToView(targetView);
    });
  });
}

function navigateToView(viewId) {
  currentView = viewId;
  
  // إخفاء كل الصفحات وتفعيل الصفحة المطلوبة
  const panes = document.querySelectorAll('.view-pane');
  panes.forEach(pane => pane.classList.remove('active'));
  
  const activePane = document.getElementById(`view-${viewId}`);
  if (activePane) {
    activePane.classList.add('active');
  }
  
  // تحديث العنوان والوصف في الهيدر العلوي
  const titles = {
    dashboard:  { title: 'لوحة التحكم', desc: 'ملخص أعمال المكتب وجلسات اليوم' },
    cases:      { title: 'القضايا والملفات', desc: 'قاعدة بيانات القضايا والدعاوى ومتابعة الإجراءات' },
    clients:    { title: 'دليل العملاء والوكلاء', desc: 'إدارة ملفات الموكلين ومعلومات الاتصال بهم' },
    sessions:   { title: 'جدول جلسات المحاكم', desc: 'تنظيم مواعيد الجلسات وتدوين القرارات والأحكام' },
    financials: { title: 'الحسابات والمحاسبة المالية', desc: 'تتبع أتعاب القضايا المستلمة والمصاريف الإدارية والرسوم' },
    tasks:      { title: 'لوحة المهام (كانبان)', desc: 'تنظيم ومتابعة الواجبات المهنية اليومية لطاقم المكتب' },
    calendar:   { title: 'الأجندة والتقويم القضائي المزدوج', desc: 'استعراض مواعيد الجلسات والمهام على تقويم هجري وميلادي تفاعلي' },
    documents:  { title: 'منشئ العقود والمستندات القانونية', desc: 'توليد العقود والتوكيلات وصحف الدعاوى الجاهزة للطباعة' },
    library:    { title: 'المكتبة القانونية الرقمية', desc: 'حفظ وتنظيم المراجع والقوانين والأحكام القضائية في مكان واحد' },
    settings:   { title: 'إعدادات البرنامج والنسخ الاحتياطي', desc: 'إدخال بيانات مكتبك وتصدير واستعادة قواعد البيانات' }
  };
  
  if (titles[viewId]) {
    document.getElementById('pageTitle').innerText = titles[viewId].title;
    document.getElementById('pageDescription').innerText = titles[viewId].desc;
  }
  
  // تحديث محتوى الصفحة عند الانتقال إليها في حال دعت الحاجة
  if (viewId === 'dashboard') renderDashboard();
  if (viewId === 'documents') {
    loadDocumentTemplate();
    populateDocGeneratorDropdowns();
  }
  if (viewId === 'calendar') renderCalendar();
  if (viewId === 'library')  loadLibrary();
}

// ==========================================================================
// 4. لوحة التحكم والإحصائيات ورسم الشارت (Dashboard Logic)
// ==========================================================================
function renderDashboard() {
  // حساب الإحصائيات الأربعة الرئيسية
  document.getElementById('stat-total-cases').innerText = cases.length;
  
  // جلسات الشهر الحالي
  const thisMonth = new Date().getMonth();
  const thisYear = new Date().getFullYear();
  const monthSessions = sessions.filter(s => {
    const sDate = new Date(s.date);
    return sDate.getMonth() === thisMonth && sDate.getFullYear() === thisYear;
  });
  document.getElementById('stat-month-sessions').innerText = monthSessions.length;
  document.getElementById('stat-total-clients').innerText = clients.length;
  
  // حساب الأرباح (الإيرادات - المصاريف)
  const totalIncome = financials.filter(f => f.type === 'دخل').reduce((sum, f) => sum + Number(f.amount), 0);
  const totalExpense = financials.filter(f => f.type === 'مصروف').reduce((sum, f) => sum + Number(f.amount), 0);
  const netProfit = totalIncome - totalExpense;
  document.getElementById('stat-net-profits').innerText = formatCurrency(netProfit);

  // عرض جدول الجلسات القادمة (أقرب 5 جلسات مرتبة زمنياً)
  const todayStr = new Date().toISOString().split('T')[0];
  const upcomingSessions = sessions
    .filter(s => s.status === 'قادمة' && s.date >= todayStr)
    .sort((a, b) => new Date(a.date + 'T' + a.time) - new Date(b.date + 'T' + b.time))
    .slice(0, 5);
    
  const sessionsTableBody = document.getElementById('dashboard-sessions-list');
  if (upcomingSessions.length === 0) {
    sessionsTableBody.innerHTML = `<tr><td colspan="5" class="empty-state-row">لا توجد جلسات محاكمة قادمة مسجلة.</td></tr>`;
  } else {
    sessionsTableBody.innerHTML = upcomingSessions.map(s => {
      const associatedCase = cases.find(c => c.id === s.caseId);
      const caseTitle = associatedCase ? associatedCase.title : 'قضية غير معروفة';
      const caseNo = associatedCase ? associatedCase.number : '';
      return `
        <tr>
          <td>
            <strong>${caseTitle}</strong>
            <div style="font-size:0.75rem;color:var(--text-muted);">رقم: ${caseNo}</div>
          </td>
          <td class="text-outfit">${formatDateArabic(s.date)} - ${s.time}</td>
          <td>${associatedCase ? associatedCase.court : 'غير محدد'}</td>
          <td>قاعة ${s.hall || '--'} / دائرية ${s.judge || '--'}</td>
          <td><span style="font-size:0.8rem;color:var(--accent-gold);">${s.requirements || 'لا توجد طلبات معينة'}</span></td>
        </tr>
      `;
    }).join('');
  }

  // عرض أحدث القضايا المضافة
  const recentCases = [...cases].reverse().slice(0, 4);
  const recentCasesList = document.getElementById('dashboard-recent-cases');
  if (recentCases.length === 0) {
    recentCasesList.innerHTML = `<div class="empty-state-row" style="padding:15px;">لا توجد قضايا مضافة حتى الآن.</div>`;
  } else {
    recentCasesList.innerHTML = recentCases.map(c => {
      const client = clients.find(cl => cl.id === c.clientId);
      return `
        <div class="recent-case-item" onclick="viewCaseTimeline(${c.id})" style="cursor:pointer;">
          <div class="rc-details">
            <span class="rc-title">${c.title}</span>
            <span class="rc-client">الموكل: ${client ? client.name : 'غير معروف'}</span>
          </div>
          <span class="badge-status ${c.status === 'جديدة' ? 'new' : c.status === 'قيد النظر' ? 'active' : 'closed'}">${c.status}</span>
        </div>
      `;
    }).join('');
  }

  // عرض المهام المطلوبة اليوم
  const urgentTasks = tasks.filter(t => t.status !== 'done').slice(0, 4);
  const dashboardTasksList = document.getElementById('dashboard-tasks-list');
  if (urgentTasks.length === 0) {
    dashboardTasksList.innerHTML = `<div class="empty-state-row" style="padding:15px;">لا توجد مهام معلقة اليوم. عمل رائع!</div>`;
  } else {
    dashboardTasksList.innerHTML = urgentTasks.map(t => `
      <div class="recent-case-item" onclick="navigateToView('tasks')" style="cursor:pointer;">
        <div class="rc-details">
          <span class="rc-title">${t.title}</span>
          <span class="rc-client text-outfit" style="color: var(--accent-gold);">${t.dueDate ? 'تاريخ الاستحقاق: ' + formatDateArabic(t.dueDate) : 'بدون تاريخ استحقاق'}</span>
        </div>
        <span class="kc-priority ${t.priority === 'عاجلة' ? 'urgent' : 'normal'}">${t.priority}</span>
      </div>
    `).join('');
  }

  // رسم المخطط المالي (SVG Chart)
  drawFinancialChart();
  
  // رسم مخطط توزيع القضايا حسب النوع
  drawCaseTypesChart();
}

// رسم مخطط بياني تفاعلي باستخدام SVG نقي (دون مكتبات خارجية لضمان السرعة والعمل بالكامل أوفلاين)
function drawFinancialChart() {
  const container = document.getElementById('financeChart');
  if (!container) return;
  
  // حساب المبيعات والمصاريف على مدار آخر 6 أشهر
  const monthsNames = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  const last6Months = [];
  const now = new Date();
  
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    last6Months.push({
      monthNum: d.getMonth(),
      year: d.getFullYear(),
      name: monthsNames[d.getMonth()],
      income: 0,
      expense: 0
    });
  }
  
  // توزيع الحركات المالية على الشهور الستة
  financials.forEach(f => {
    const fDate = new Date(f.date);
    const fMonth = fDate.getMonth();
    const fYear = fDate.getFullYear();
    
    const targetMonth = last6Months.find(m => m.monthNum === fMonth && m.year === fYear);
    if (targetMonth) {
      if (f.type === 'دخل') targetMonth.income += Number(f.amount);
      else if (f.type === 'مصروف') targetMonth.expense += Number(f.amount);
    }
  });

  // العثور على القيمة العظمى للرسم لتحديد مقياس الارتفاع
  const maxVal = Math.max(...last6Months.map(m => Math.max(m.income, m.expense)), 5000); // حد أدنى 5000 للمقياس
  
  // بناء كود الـ SVG
  const width = 500;
  const height = 180;
  const padding = 30;
  const chartWidth = width - (padding * 2);
  const chartHeight = height - (padding * 2);
  
  // حساب إحداثيات النقاط للرسم البياني
  const pointsIncome = [];
  const pointsExpense = [];
  const xStep = chartWidth / 5;
  
  last6Months.forEach((m, idx) => {
    const x = padding + (idx * xStep);
    // الإيرادات (منحنى أخضر)
    const yInc = height - padding - ((m.income / maxVal) * chartHeight);
    pointsIncome.push(`${x},${yInc}`);
    // المصروفات (منحنى أحمر)
    const yExp = height - padding - ((m.expense / maxVal) * chartHeight);
    pointsExpense.push(`${x},${yExp}`);
  });

  const pathIncData = `M ${pointsIncome.join(' L ')}`;
  const pathExpData = `M ${pointsExpense.join(' L ')}`;

  // بناء نقاط تظليل الخلفية تحت المنحنيات لعمل تأثير متدرج (Gradient Area)
  const areaIncData = `${pathIncData} L ${padding + 5 * xStep},${height - padding} L ${padding},${height - padding} Z`;
  const areaExpData = `${pathExpData} L ${padding + 5 * xStep},${height - padding} L ${padding},${height - padding} Z`;

  let svgContent = `
    <svg viewBox="0 0 ${width} ${height}" class="chart-svg">
      <defs>
        <linearGradient id="incGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#10b981" stop-opacity="0.3"/>
          <stop offset="100%" stop-color="#10b981" stop-opacity="0.0"/>
        </linearGradient>
        <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ef4444" stop-opacity="0.2"/>
          <stop offset="100%" stop-color="#ef4444" stop-opacity="0.0"/>
        </linearGradient>
      </defs>
      
      <!-- خطوط الشبكة الأفقية -->
      <line x1="${padding}" y1="${padding}" x2="${width - padding}" y2="${padding}" stroke="rgba(255,255,255,0.05)" stroke-width="1" />
      <line x1="${padding}" y1="${padding + chartHeight/2}" x2="${width - padding}" y2="${padding + chartHeight/2}" stroke="rgba(255,255,255,0.05)" stroke-width="1" />
      <line x1="${padding}" y1="${height - padding}" x2="${width - padding}" y2="${height - padding}" stroke="rgba(255,255,255,0.1)" stroke-width="1" />
      
      <!-- خطوط المقياس الرأسي -->
      <text x="${padding - 5}" y="${padding + 4}" fill="var(--text-muted)" font-size="8" text-anchor="end" font-family="var(--font-english)">${Math.round(maxVal)}</text>
      <text x="${padding - 5}" y="${padding + chartHeight/2 + 3}" fill="var(--text-muted)" font-size="8" text-anchor="end" font-family="var(--font-english)">${Math.round(maxVal/2)}</text>
      <text x="${padding - 5}" y="${height - padding + 3}" fill="var(--text-muted)" font-size="8" text-anchor="end" font-family="var(--font-english)">0</text>
      
      <!-- تظليل المساحة تحت المنحنى -->
      <path d="${areaIncData}" fill="url(#incGrad)" />
      <path d="${areaExpData}" fill="url(#expGrad)" />

      <!-- خطوط المنحنى الفعلي -->
      <path d="${pathIncData}" fill="none" stroke="#10b981" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
      <path d="${pathExpData}" fill="none" stroke="#ef4444" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
  `;

  // رسم نقاط التفاعل والشهور أسفل المحور
  last6Months.forEach((m, idx) => {
    const x = padding + (idx * xStep);
    const yInc = height - padding - ((m.income / maxVal) * chartHeight);
    const yExp = height - padding - ((m.expense / maxVal) * chartHeight);
    
    // نقاط منحنى الدخل
    svgContent += `<circle cx="${x}" cy="${yInc}" r="4" fill="#10b981" stroke="var(--bg-sidebar)" stroke-width="1.5" />`;
    // نقاط منحنى المصروف
    svgContent += `<circle cx="${x}" cy="${yExp}" r="4" fill="#ef4444" stroke="var(--bg-sidebar)" stroke-width="1.5" />`;
    
    // أسماء الشهور
    svgContent += `<text x="${x}" y="${height - 10}" fill="var(--text-muted)" font-size="9" text-anchor="middle" font-weight="600">${m.name}</text>`;
  });

  svgContent += `</svg>`;
  container.innerHTML = svgContent;
}

// ==========================================================================
// 5. إدارة القضايا والملفات (Cases Logic)
// ==========================================================================
function renderCases() {
  const tbody = document.getElementById('cases-list-body');
  const searchVal = document.getElementById('caseSearch').value.toLowerCase();
  const typeFilter = document.getElementById('caseTypeFilter').value;
  const statusFilter = document.getElementById('caseStatusFilter').value;
  
  // فلترة القضايا بناءً على البحث والخيارات المحددة
  const filteredCases = cases.filter(c => {
    const client = clients.find(cl => cl.id === c.clientId);
    const clientName = client ? client.name.toLowerCase() : '';
    const matchSearch = c.title.toLowerCase().includes(searchVal) || 
                        c.number.toLowerCase().includes(searchVal) || 
                        clientName.includes(searchVal);
    
    const matchType = typeFilter === '' || c.type === typeFilter;
    const matchStatus = statusFilter === '' || c.status === statusFilter;
    
    return matchSearch && matchType && matchStatus;
  });

  if (filteredCases.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="empty-state-row">لا توجد قضايا تطابق معايير البحث والفلترة.</td></tr>`;
    return;
  }

  tbody.innerHTML = filteredCases.map(c => {
    const client = clients.find(cl => cl.id === c.clientId);
    return `
      <tr>
        <td class="text-outfit" style="font-weight:700;">${c.number}</td>
        <td>
          <a href="#" onclick="viewCaseTimeline(${c.id}); return false;" style="text-decoration:none; color:var(--text-main); font-weight:700;">${c.title}</a>
        </td>
        <td><span class="badge" style="background-color:rgba(255,255,255,0.05); color:var(--text-main);">${c.type}</span></td>
        <td>
          <a href="#" onclick="viewClientProfile(${c.clientId}); return false;" style="color:var(--accent-gold); text-decoration:none; font-weight:600;">
            ${client ? client.name : 'غير محدد'}
          </a>
        </td>
        <td>
          <div style="font-size:0.85rem;">${c.court}</div>
        </td>
        <td><span class="badge-status ${c.status === 'جديدة' ? 'new' : c.status === 'قيد النظر' ? 'active' : 'closed'}">${c.status}</span></td>
        <td class="text-outfit">${c.startDate ? formatDateArabic(c.startDate) : '--'}</td>
        <td>
          <div class="action-btns">
            <button class="btn btn-outline btn-sm" onclick="editCase(${c.id})" title="تعديل">
              تعديل
            </button>
            <button class="btn btn-danger btn-sm" onclick="deleteCase(${c.id})" title="حذف">
              حذف
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

// ربط مستمعات البحث والفلترة للقضايا
document.getElementById('caseSearch').addEventListener('input', renderCases);
document.getElementById('caseTypeFilter').addEventListener('change', renderCases);
document.getElementById('caseStatusFilter').addEventListener('change', renderCases);

// حفظ / تحديث قضية
async function handleCaseSubmit(e) {
  e.preventDefault();
  
  const id = document.getElementById('case-id').value;
  const newCase = {
    number: document.getElementById('case-number').value,
    title: document.getElementById('case-title').value,
    clientId: Number(document.getElementById('case-clientId').value),
    clientRole: document.getElementById('case-clientRole').value,
    court: document.getElementById('case-court').value,
    type: document.getElementById('case-type').value,
    opponent: document.getElementById('case-opponent').value,
    opponentLawyer: document.getElementById('case-opponentLawyer').value,
    startDate: document.getElementById('case-startDate').value,
    status: document.getElementById('case-status').value,
    description: document.getElementById('case-description').value
  };

  try {
    if (id) {
      // تحديث قضية قائمة
      newCase.id = Number(id);
      await dbManager.update('cases', newCase);
      showToast("تم تحديث بيانات القضية بنجاح.", "success");
    } else {
      // إضافة قضية جديدة
      await dbManager.add('cases', newCase);
      showToast("تم تسجيل القضية الجديدة بنجاح.", "success");
    }
    
    closeModal('caseModal');
    document.getElementById('caseForm').reset();
    await refreshAllData();
    updateAllViews();
  } catch (error) {
    console.error(error);
    showToast("خطأ أثناء حفظ القضية في قاعدة البيانات.", "error");
  }
}

// تعديل قضية
async function editCase(id) {
  const c = cases.find(item => item.id === id);
  if (!c) return;

  document.getElementById('caseModalTitle').innerText = "تعديل بيانات القضية";
  document.getElementById('case-id').value = c.id;
  document.getElementById('case-number').value = c.number;
  document.getElementById('case-title').value = c.title;
  document.getElementById('case-clientId').value = c.clientId;
  document.getElementById('case-clientRole').value = c.clientRole;
  document.getElementById('case-court').value = c.court;
  document.getElementById('case-type').value = c.type;
  document.getElementById('case-opponent').value = c.opponent || '';
  document.getElementById('case-opponentLawyer').value = c.opponentLawyer || '';
  document.getElementById('case-startDate').value = c.startDate || '';
  document.getElementById('case-status').value = c.status;
  document.getElementById('case-description').value = c.description || '';

  openModal('caseModal');
}

// حذف قضية
async function deleteCase(id) {
  if (confirm("هل أنت متأكد من رغبتك في حذف هذه القضية بالكامل؟ سيتم مسح الجلسات والحركات المالية المرتبطة بها.")) {
    try {
      await dbManager.delete('cases', id);
      
      // حذف الجلسات والمعاملات المالية المرتبطة
      const sessionsToDelete = sessions.filter(s => s.caseId === id);
      for (const s of sessionsToDelete) {
        await dbManager.delete('sessions', s.id);
      }
      
      const financialsToDelete = financials.filter(f => f.caseId === id);
      for (const f of financialsToDelete) {
        await dbManager.delete('financials', f.id);
      }

      // حذف المرفقات المرتبطة بالقضية
      try {
        const allAttachments = await dbManager.getAll('attachments');
        const attachmentsToDelete = allAttachments.filter(att => att.caseId === id);
        for (const att of attachmentsToDelete) {
          await dbManager.delete('attachments', att.id);
        }
      } catch (err) {
        console.error("خطأ أثناء حذف مرفقات القضية:", err);
      }

      showToast("تم حذف القضية وما يتعلق بها بنجاح.", "success");
      await refreshAllData();
      updateAllViews();
    } catch (error) {
      console.error(error);
      showToast("حدث خطأ أثناء محاولة حذف القضية.", "error");
    }
  }
}

// عرض الخط الزمني ومحتويات القضية (Timeline View)
function viewCaseTimeline(caseId) {
  activeCaseId = caseId;
  const c = cases.find(item => item.id === caseId);
  if (!c) return;
  
  const client = clients.find(item => item.id === c.clientId);
  
  document.getElementById('detail-caseTitle').innerText = c.title;
  document.getElementById('detail-caseNumber').innerText = `رقم القضية: ${c.number}`;
  
  document.getElementById('detail-clientName').innerHTML = client 
    ? `<a href="#" onclick="closeModal('caseDetailsModal'); viewClientProfile(${client.id}); return false;" style="color:var(--accent-gold);text-decoration:none;">${client.name}</a>`
    : 'غير معروف';
    
  document.getElementById('detail-clientRole').innerText = c.clientRole;
  document.getElementById('detail-caseType').innerText = c.type;
  document.getElementById('detail-court').innerText = c.court;
  document.getElementById('detail-opponent').innerText = c.opponent || 'غير محدد';
  document.getElementById('detail-opponentLawyer').innerText = c.opponentLawyer || 'غير محدد';
  document.getElementById('detail-startDate').innerText = c.startDate ? formatDateArabic(c.startDate) : '--';
  document.getElementById('detail-description').innerText = c.description || 'لا توجد ملاحظات أو شرح مضاف لهذه القضية.';
  
  // معالجة شارة الحالة
  const statusBadge = document.getElementById('detail-status');
  statusBadge.className = `badge-status ${c.status === 'جديدة' ? 'new' : c.status === 'قيد النظر' ? 'active' : 'closed'}`;
  statusBadge.innerText = c.status;

  // الموقف المالي للقضية
  const caseIncome = financials.filter(f => f.caseId === caseId && f.type === 'دخل').reduce((sum, f) => sum + Number(f.amount), 0);
  const caseExpense = financials.filter(f => f.caseId === caseId && f.type === 'مصروف').reduce((sum, f) => sum + Number(f.amount), 0);
  
  document.getElementById('detail-fin-income').innerText = `${formatCurrency(caseIncome)} ج.م`;
  document.getElementById('detail-fin-expense').innerText = `${formatCurrency(caseExpense)} ج.م`;

  // جلب كافة جلسات هذه القضية
  const caseSessions = sessions
    .filter(s => s.caseId === caseId)
    .sort((a, b) => new Date(a.date + 'T' + a.time) - new Date(b.date + 'T' + b.time));

  const timelineContainer = document.getElementById('case-sessions-timeline');
  if (caseSessions.length === 0) {
    timelineContainer.innerHTML = `<div class="empty-state-row">لا توجد جلسات محاكمة مسجلة لهذه القضية بعد.</div>`;
  } else {
    timelineContainer.innerHTML = caseSessions.map(s => `
      <div class="timeline-step ${s.status === 'منتهية' ? 'completed' : ''}">
        <div class="ts-header">
          <span class="text-outfit" style="color:var(--accent-gold);">${formatDateArabic(s.date)} - ${s.time}</span>
          <span class="badge" style="background-color:${s.status === 'منتهية' ? 'var(--success-bg)' : 'var(--warning-bg)'}; color:${s.status === 'منتهية' ? 'var(--success)' : 'var(--warning)'};">${s.status}</span>
        </div>
        <div class="ts-title">قاعة ${s.hall || '--'} | دائرة ${s.judge || '--'}</div>
        ${s.requirements ? `<div class="ts-desc"><strong>المطلوب:</strong> ${s.requirements}</div>` : ''}
        ${s.decision ? `<div class="ts-desc" style="color:var(--success); font-weight:600;"><strong>القرار:</strong> ${s.decision}</div>` : ''}
      </div>
    `).join('');
  }

  renderCaseAttachments(caseId);
  openModal('caseDetailsModal');
}

// ==========================================================================
// 6. إدارة دليل العملاء (Clients Logic)
// ==========================================================================
function renderClients() {
  const grid = document.getElementById('clients-grid');
  const searchVal = document.getElementById('clientSearch').value.toLowerCase();
  
  const filteredClients = clients.filter(cl => {
    return cl.name.toLowerCase().includes(searchVal) || 
           cl.phone.includes(searchVal) || 
           (cl.nationalId && cl.nationalId.includes(searchVal));
  });

  if (filteredClients.length === 0) {
    grid.innerHTML = `<div class="empty-state-row" style="grid-column: span 3; padding: 60px;">لا يوجد موكلون مسجلون يطابقون معايير البحث.</div>`;
    return;
  }

  grid.innerHTML = filteredClients.map(cl => {
    // حساب عدد قضايا هذا العميل
    const clientCases = cases.filter(c => c.clientId === cl.id);
    const activeCases = clientCases.filter(c => c.status !== 'مغلقة').length;
    
    // أول حرف من الاسم للأفاتار
    const firstLetter = cl.name.trim().charAt(0);
    
    return `
      <div class="client-card">
        <div class="cc-header">
          <div class="cc-avatar">${firstLetter}</div>
          <div class="cc-info">
            <span class="cc-name">${cl.name}</span>
            <span class="cc-phone text-outfit">${cl.phone}</span>
          </div>
        </div>
        
        <div class="cc-stats-box">
          <div class="cc-stat-item">
            <span class="cc-stat-val text-outfit" style="color:var(--accent-gold);">${clientCases.length}</span>
            <span class="cc-stat-lbl">القضايا</span>
          </div>
          <div style="width: 1px; background-color: var(--border-color);"></div>
          <div class="cc-stat-item">
            <span class="cc-stat-val text-outfit" style="color:var(--success);">${activeCases}</span>
            <span class="cc-stat-lbl">قيد العمل</span>
          </div>
        </div>

        <div class="action-btns" style="margin-top:auto;">
          <button class="btn btn-outline btn-sm w-full" onclick="viewClientProfile(${cl.id})">الملف المالي والقانوني</button>
          <div style="display:flex; width:100%; gap:6px;">
            <button class="btn btn-outline btn-sm" style="flex:1;" onclick="editClient(${cl.id})" title="تعديل">تعديل</button>
            <button class="btn btn-danger btn-sm" style="flex:1;" onclick="deleteClient(${cl.id})" title="حذف">حذف</button>
            <button class="wa-btn" title="تواصل عبر واتساب" onclick="openWhatsAppModal(${cl.id}, 'custom', null)">
              <svg viewBox="0 0 24 24" fill="currentColor" style="width: 20px; height: 20px;">
                <path d="M12.012 2c-5.506 0-9.989 4.478-9.99 9.984a9.96 9.96 0 0 0 1.333 4.982L2 22l5.202-1.362a9.92 9.92 0 0 0 4.808 1.238h.005c5.507 0 9.99-4.478 9.99-9.986 0-2.67-1.037-5.178-2.923-7.065C17.198 2.94 14.686 2 12.012 2zm5.727 14.122c-.314.887-1.543 1.63-2.13 1.68-.538.046-1.242.062-1.99-.177-3.076-1.026-5.067-4.108-5.221-4.31-.154-.203-1.254-1.657-1.254-3.158 0-1.502.784-2.24 1.062-2.54.278-.3.606-.375.808-.375.202 0 .404.002.58.01.183.007.43-.072.674.51.25.597.854 2.062.927 2.213.074.152.124.33.023.533-.102.203-.152.33-.3.508-.148.177-.312.395-.445.53-.148.148-.302.31-.13.605.173.296.768 1.258 1.65 2.04.137.121.263.22.38.307 1.135.836 1.785.736 2.06.417.135-.152.58-.675.832-1.014.252-.34.505-.28.854-.152.35.127 2.203 1.03 2.582 1.218.378.188.63.28.72.433.09.152.09.882-.224 1.77z"/>
              </svg>
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

document.getElementById('clientSearch').addEventListener('input', renderClients);

// حفظ / تحديث عميل
async function handleClientSubmit(e) {
  e.preventDefault();
  
  const id = document.getElementById('client-id').value;
  const newClient = {
    name: document.getElementById('client-name').value,
    phone: document.getElementById('client-phone').value,
    nationalId: document.getElementById('client-nationalId').value,
    email: document.getElementById('client-email').value,
    address: document.getElementById('client-address').value,
    notes: document.getElementById('client-notes').value
  };

  try {
    if (id) {
      newClient.id = Number(id);
      await dbManager.update('clients', newClient);
      showToast("تم تحديث بيانات العميل بنجاح.", "success");
    } else {
      await dbManager.add('clients', newClient);
      showToast("تم تسجيل العميل الجديد بنجاح.", "success");
    }
    
    closeModal('clientModal');
    document.getElementById('clientForm').reset();
    await refreshAllData();
    updateAllViews();
  } catch (error) {
    console.error(error);
    showToast("خطأ أثناء حفظ العميل.", "error");
  }
}

// تعديل بيانات عميل
function editClient(id) {
  const cl = clients.find(item => item.id === id);
  if (!cl) return;

  document.getElementById('clientModalTitle').innerText = "تعديل بيانات العميل";
  document.getElementById('client-id').value = cl.id;
  document.getElementById('client-name').value = cl.name;
  document.getElementById('client-phone').value = cl.phone;
  document.getElementById('client-nationalId').value = cl.nationalId || '';
  document.getElementById('client-email').value = cl.email || '';
  document.getElementById('client-address').value = cl.address || '';
  document.getElementById('client-notes').value = cl.notes || '';

  openModal('clientModal');
}

// حذف عميل
async function deleteClient(id) {
  // التحقق من وجود قضايا متعلقة بالعميل أولاً لمنع حدوث مشاكل تكامل البيانات
  const associatedCases = cases.filter(c => c.clientId === id);
  if (associatedCases.length > 0) {
    alert(`لا يمكن حذف هذا العميل لوجود (${associatedCases.length}) قضايا مسجلة باسمه. قم بحذف القضايا أولاً.`);
    return;
  }
  
  if (confirm("هل تريد حذف هذا العميل نهائياً من دليل الهاتف والعناوين؟")) {
    try {
      await dbManager.delete('clients', id);
      
      // حذف التوكيلات والمرفقات المرتبطة بالعميل
      try {
        const allAttachments = await dbManager.getAll('attachments');
        const attachmentsToDelete = allAttachments.filter(att => att.clientId === id);
        for (const att of attachmentsToDelete) {
          await dbManager.delete('attachments', att.id);
        }
      } catch (err) {
        console.error("خطأ أثناء حذف مرفقات العميل:", err);
      }

      showToast("تم حذف العميل بنجاح.", "success");
      await refreshAllData();
      updateAllViews();
    } catch (error) {
      console.error(error);
      showToast("فشل حذف الموكل.", "error");
    }
  }
}

// عرض ملف العميل الكامل (Client Profile Modal)
let activeProfileTab = 'profile-tab-cases';
function viewClientProfile(clientId) {
  activeClientId = clientId;
  const cl = clients.find(item => item.id === clientId);
  if (!cl) return;

  document.getElementById('profile-clientName').innerText = cl.name;
  document.getElementById('profile-clientPhone').innerText = cl.phone;
  document.getElementById('profile-clientNationalId').innerText = cl.nationalId || '--';
  document.getElementById('profile-clientEmail').innerText = cl.email || '--';
  document.getElementById('profile-clientAddress').innerText = cl.address || 'غير محدد';
  document.getElementById('profile-clientNotes').innerText = cl.notes || 'لا توجد ملاحظات عامة.';

  // فلترة قضايا وحسابات العميل
  const clientCases = cases.filter(c => c.clientId === clientId);
  const clientCaseIds = clientCases.map(c => c.id);
  const clientFinances = financials.filter(f => clientCaseIds.includes(f.caseId));

  // تعبئة جدول قضايا العميل
  const casesTable = document.getElementById('profile-cases-list');
  if (clientCases.length === 0) {
    casesTable.innerHTML = `<tr><td colspan="5" class="empty-state-row">لا توجد قضايا مسجلة لهذا العميل.</td></tr>`;
  } else {
    casesTable.innerHTML = clientCases.map(c => `
      <tr>
        <td class="text-outfit">${c.number}</td>
        <td><strong>${c.title}</strong></td>
        <td>${c.clientRole}</td>
        <td>${c.court}</td>
        <td><span class="badge-status ${c.status === 'جديدة' ? 'new' : c.status === 'قيد النظر' ? 'active' : 'closed'}">${c.status}</span></td>
      </tr>
    `).join('');
  }

  // تعبئة جدول حسابات العميل
  const finTable = document.getElementById('profile-fin-list');
  if (clientFinances.length === 0) {
    finTable.innerHTML = `<tr><td colspan="5" class="empty-state-row">لا توجد حركات مالية مسجلة باسم هذا العميل.</td></tr>`;
  } else {
    finTable.innerHTML = clientFinances.map(f => {
      const associatedCase = cases.find(c => c.id === f.caseId);
      return `
        <tr>
          <td class="text-outfit">${formatDateArabic(f.date)}</td>
          <td>${associatedCase ? associatedCase.title : 'غير معروفة'}</td>
          <td><span class="badge ${f.type === 'دخل' ? 'text-green' : 'text-red'}" style="background-color:${f.type === 'دخل' ? 'var(--success-bg)' : 'var(--danger-bg)'};">${f.type === 'دخل' ? 'قبض أتعاب' : 'صرف رسوم'}</span></td>
          <td>${f.description}</td>
          <td class="text-outfit ${f.type === 'دخل' ? 'text-green' : 'text-red'}">${formatCurrency(f.amount)} ج.م</td>
        </tr>
      `;
    }).join('');
  }

  // تنشيط التبويب الأول تلقائياً
  switchProfileTab('profile-tab-cases');
  renderClientAttachments(clientId);
  openModal('clientProfileModal');
}

function switchProfileTab(tabId) {
  activeProfileTab = tabId;
  const tabButtons = document.querySelectorAll('.p-tab');
  tabButtons.forEach(btn => {
    if (btn.getAttribute('onclick').includes(tabId)) btn.classList.add('active');
    else btn.classList.remove('active');
  });

  const tabContents = document.querySelectorAll('.profile-tab-content');
  tabContents.forEach(content => {
    if (content.id === tabId) content.classList.add('active');
    else content.classList.remove('active');
  });
}

// ==========================================================================
// 7. إدارة جلسات المحاكم (Sessions Logic)
// ==========================================================================
function renderSessions() {
  const container = document.getElementById('sessions-timeline-list');
  const dateFilter = document.getElementById('sessionDateFilter').value;
  const statusFilter = document.getElementById('sessionStatusFilter').value;
  
  // فلترة الجلسات
  const filteredSessions = sessions.filter(s => {
    const matchDate = dateFilter === '' || s.date === dateFilter;
    const matchStatus = statusFilter === '' || s.status === statusFilter;
    return matchDate && matchStatus;
  });

  // ترتيب الجلسات من الأحدث إلى الأقدم بالنسبة للماضي، والقريب فالعيد للمستقبل
  filteredSessions.sort((a, b) => new Date(a.date + 'T' + a.time) - new Date(b.date + 'T' + b.time));

  if (filteredSessions.length === 0) {
    container.innerHTML = `<div class="empty-state-row" style="background-color: var(--bg-card); border-radius: var(--border-radius-lg); padding: 50px;">لا توجد جلسات مجدولة مسجلة وفقاً لهذه الفلترة.</div>`;
    return;
  }

  container.innerHTML = filteredSessions.map(s => {
    const associatedCase = cases.find(c => c.id === s.caseId);
    const caseTitle = associatedCase ? associatedCase.title : 'قضية غير معروفة';
    const caseNo = associatedCase ? associatedCase.number : '';
    
    const isUrgent = s.status === 'قادمة' && s.requirements && s.requirements.includes("عاجل");
    
    return `
      <div class="timeline-event ${isUrgent ? 'urgent' : ''}">
        <div class="te-badge"></div>
        <div class="timeline-card">
          <div class="te-info">
            <span class="te-case">
              <a href="#" onclick="viewCaseTimeline(${s.caseId}); return false;" style="color:var(--text-main); text-decoration:none;">
                ${caseTitle} <span style="font-size:0.8rem; font-weight:normal; color:var(--text-muted);">(قضية رقم: ${caseNo})</span>
              </a>
            </span>
            <div class="te-datetime">
              <span>التاريخ: <strong class="text-outfit">${formatDateArabic(s.date)}</strong></span>
              <span>الساعة: <strong class="text-outfit">${s.time}</strong></span>
            </div>
            <div class="te-court">المحكمة: <strong>${associatedCase ? associatedCase.court : '--'}</strong> | قاعة: <strong>${s.hall || '--'}</strong> | دائرة: <strong>${s.judge || '--'}</strong></div>
            
            ${s.requirements ? `
              <div class="te-reqs">
                <strong>الطلبات المقررة بالجلسة:</strong> ${s.requirements}
              </div>
            ` : ''}

            ${s.decision ? `
              <div class="te-decision">
                <strong>قرار الجلسة أو منطوق الحكم:</strong> ${s.decision}
              </div>
            ` : ''}
          </div>
          
          <div class="te-actions">
            <span class="badge" style="background-color:${s.status === 'منتهية' ? 'var(--success-bg)' : 'var(--warning-bg)'}; color:${s.status === 'منتهية' ? 'var(--success)' : 'var(--warning)'}; font-weight:800; padding:6px 12px; border-radius:12px; margin-bottom:10px;">${s.status}</span>
            <div class="action-btns" style="display:flex; align-items:center; gap:6px;">
              <button class="btn btn-outline btn-sm" onclick="editSession(${s.id})">تعديل القرار</button>
              <button class="btn btn-danger btn-sm" onclick="deleteSession(${s.id})">حذف</button>
              <button class="wa-btn" title="إرسال تذكير بالواتساب" onclick="openWhatsAppModal(${associatedCase ? associatedCase.clientId : 'null'}, 'session', ${s.id})">
                <svg viewBox="0 0 24 24" fill="currentColor" style="width: 20px; height: 20px;">
                  <path d="M12.012 2c-5.506 0-9.989 4.478-9.99 9.984a9.96 9.96 0 0 0 1.333 4.982L2 22l5.202-1.362a9.92 9.92 0 0 0 4.808 1.238h.005c5.507 0 9.99-4.478 9.99-9.986 0-2.67-1.037-5.178-2.923-7.065C17.198 2.94 14.686 2 12.012 2zm5.727 14.122c-.314.887-1.543 1.63-2.13 1.68-.538.046-1.242.062-1.99-.177-3.076-1.026-5.067-4.108-5.221-4.31-.154-.203-1.254-1.657-1.254-3.158 0-1.502.784-2.24 1.062-2.54.278-.3.606-.375.808-.375.202 0 .404.002.58.01.183.007.43-.072.674.51.25.597.854 2.062.927 2.213.074.152.124.33.023.533-.102.203-.152.33-.3.508-.148.177-.312.395-.445.53-.148.148-.302.31-.13.605.173.296.768 1.258 1.65 2.04.137.121.263.22.38.307 1.135.836 1.785.736 2.06.417.135-.152.58-.675.832-1.014.252-.34.505-.28.854-.152.35.127 2.203 1.03 2.582 1.218.378.188.63.28.72.433.09.152.09.882-.224 1.77z"/>
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

document.getElementById('sessionDateFilter').addEventListener('change', renderSessions);
document.getElementById('sessionStatusFilter').addEventListener('change', renderSessions);

// حفظ جلسة
async function handleSessionSubmit(e) {
  e.preventDefault();
  
  const id = document.getElementById('session-id').value;
  const newSession = {
    caseId: Number(document.getElementById('session-caseId').value),
    date: document.getElementById('session-date').value,
    time: document.getElementById('session-time').value,
    hall: document.getElementById('session-hall').value,
    judge: document.getElementById('session-judge').value,
    requirements: document.getElementById('session-requirements').value,
    decision: document.getElementById('session-decision').value,
    status: document.getElementById('session-status').value
  };

  try {
    if (id) {
      newSession.id = Number(id);
      await dbManager.update('sessions', newSession);
      showToast("تم تحديث معلومات الجلسة وقرارها.", "success");
    } else {
      await dbManager.add('sessions', newSession);
      showToast("تمت جدولة الجلسة الجديدة بنجاح.", "success");
    }
    
    closeModal('sessionModal');
    document.getElementById('sessionForm').reset();
    await refreshAllData();
    updateAllViews();
  } catch (error) {
    console.error(error);
    showToast("حدث خطأ أثناء حفظ الجلسة.", "error");
  }
}

// تعديل جلسة
function editSession(id) {
  const s = sessions.find(item => item.id === id);
  if (!s) return;

  document.getElementById('sessionModalTitle').innerText = "تعديل تفاصيل الجلسة";
  document.getElementById('session-id').value = s.id;
  document.getElementById('session-caseId').value = s.caseId;
  document.getElementById('session-date').value = s.date;
  document.getElementById('session-time').value = s.time;
  document.getElementById('session-hall').value = s.hall || '';
  document.getElementById('session-judge').value = s.judge || '';
  document.getElementById('session-requirements').value = s.requirements || '';
  document.getElementById('session-decision').value = s.decision || '';
  document.getElementById('session-status').value = s.status;

  openModal('sessionModal');
}

// حذف جلسة
async function deleteSession(id) {
  if (confirm("هل تود إزالة هذه الجلسة المجدولة نهائياً؟")) {
    try {
      await dbManager.delete('sessions', id);
      showToast("تم حذف الجلسة بنجاح.", "success");
      await refreshAllData();
      updateAllViews();
    } catch (error) {
      console.error(error);
      showToast("خطأ أثناء حذف الجلسة.", "error");
    }
  }
}

// ==========================================================================
// 8. الإدارة المالية والمحاسبية (Financials Logic)
// ==========================================================================
function renderFinancials() {
  const tbody = document.getElementById('financials-list-body');
  const typeFilter = document.getElementById('finTypeFilter').value;
  const caseFilter = document.getElementById('finCaseFilter').value;
  
  // فلترة المعاملات
  const filteredFinances = financials.filter(f => {
    const matchType = typeFilter === '' || f.type === typeFilter;
    const matchCase = caseFilter === '' || f.caseId === Number(caseFilter);
    return matchType && matchCase;
  });

  // ترتيب الحركات المالية من الأحدث إلى الأقدم
  filteredFinances.sort((a, b) => new Date(b.date) - new Date(a.date));

  // حساب الإجماليات
  const totalIncome = financials.filter(f => f.type === 'دخل').reduce((sum, f) => sum + Number(f.amount), 0);
  const totalExpense = financials.filter(f => f.type === 'مصروف').reduce((sum, f) => sum + Number(f.amount), 0);
  const netProfit = totalIncome - totalExpense;

  document.getElementById('fin-total-income').innerText = `${formatCurrency(totalIncome)} ج.م`;
  document.getElementById('fin-total-expense').innerText = `${formatCurrency(totalExpense)}  ج.م`;
  document.getElementById('fin-net-profit').innerText = `${formatCurrency(netProfit)} ج.م`;

  if (filteredFinances.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-state-row">لا توجد حركات مالية مسجلة تطابق التصفية الحالية.</td></tr>`;
    return;
  }

  tbody.innerHTML = filteredFinances.map(f => {
    const associatedCase = cases.find(c => c.id === f.caseId);
    return `
      <tr>
        <td class="text-outfit">${formatDateArabic(f.date)}</td>
        <td><strong>${associatedCase ? associatedCase.title : 'غير مرتبطة بقضية'}</strong></td>
        <td>
          <span class="badge ${f.type === 'دخل' ? 'text-green' : 'text-red'}" style="background-color:${f.type === 'دخل' ? 'var(--success-bg)' : 'var(--danger-bg)'};">
            ${f.type === 'دخل' ? 'إيراد (أتعاب)' : 'مصروف (رسوم)'}
          </span>
        </td>
        <td>${f.description}</td>
        <td>${f.method}</td>
        <td class="text-outfit ${f.type === 'دخل' ? 'text-green' : 'text-red'}" style="font-weight:700;">${f.type === 'دخل' ? '+' : '-'}${formatCurrency(f.amount)} ج.م</td>
        <td>
          <div class="action-btns" style="display:flex; align-items:center; gap:6px;">
            <button class="btn btn-outline btn-sm" onclick="printInvoicePreview(${f.id})">طباعة السند</button>
            <button class="btn btn-danger btn-sm" onclick="deleteFinancial(${f.id})">حذف</button>
            <button class="wa-btn" title="إرسال السند بالواتساب" onclick="openWhatsAppModal(${associatedCase ? associatedCase.clientId : 'null'}, 'payment', ${f.id})">
              <svg viewBox="0 0 24 24" fill="currentColor" style="width: 20px; height: 20px;">
                <path d="M12.012 2c-5.506 0-9.989 4.478-9.99 9.984a9.96 9.96 0 0 0 1.333 4.982L2 22l5.202-1.362a9.92 9.92 0 0 0 4.808 1.238h.005c5.507 0 9.99-4.478 9.99-9.986 0-2.67-1.037-5.178-2.923-7.065C17.198 2.94 14.686 2 12.012 2zm5.727 14.122c-.314.887-1.543 1.63-2.13 1.68-.538.046-1.242.062-1.99-.177-3.076-1.026-5.067-4.108-5.221-4.31-.154-.203-1.254-1.657-1.254-3.158 0-1.502.784-2.24 1.062-2.54.278-.3.606-.375.808-.375.202 0 .404.002.58.01.183.007.43-.072.674.51.25.597.854 2.062.927 2.213.074.152.124.33.023.533-.102.203-.152.33-.3.508-.148.177-.312.395-.445.53-.148.148-.302.31-.13.605.173.296.768 1.258 1.65 2.04.137.121.263.22.38.307 1.135.836 1.785.736 2.06.417.135-.152.58-.675.832-1.014.252-.34.505-.28.854-.152.35.127 2.203 1.03 2.582 1.218.378.188.63.28.72.433.09.152.09.882-.224 1.77z"/>
              </svg>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

document.getElementById('finTypeFilter').addEventListener('change', renderFinancials);
document.getElementById('finCaseFilter').addEventListener('change', renderFinancials);

// فتح نافذة لتسجيل معاملة جديدة بنوع دخل أو مصروف
function openAddTransactionModal(type) {
  document.getElementById('financialForm').reset();
  document.getElementById('fin-id').value = '';
  document.getElementById('fin-type').value = type;
  document.getElementById('fin-date').value = new Date().toISOString().split('T')[0]; // اليوم كافتراضي
  
  const title = type === 'دخل' ? "تسجيل سند قبض أتعاب" : "تسجيل سند صرف مصاريف ورسوم";
  document.getElementById('financialModalTitle').innerText = title;
  document.getElementById('fin-submit-btn').innerText = title;

  // تغيير فئات الحركة حسب النوع
  const categorySelect = document.getElementById('fin-category');
  if (type === 'دخل') {
    categorySelect.innerHTML = `
      <option value="مقدم أتعاب">مقدم أتعاب تعاقد</option>
      <option value="دفعة أتعاب دورية">دفعة أتعاب دورية</option>
      <option value="أتعاب حكم نهائي">أتعاب حكم/استحقاق نهائي</option>
      <option value="استشارة قانونية">استشارة قانونية سريعة</option>
      <option value="أخرى">أخرى</option>
    `;
  } else {
    categorySelect.innerHTML = `
      <option value="رسوم قضائية">رسوم قضائية للمحكمة</option>
      <option value="دمغات وشهادات">دمغات وشهادات رسمية</option>
      <option value="مصاريف تصوير ومستندات">تصوير مستندات وأوراق</option>
      <option value="مصاريف انتقال ومواصلات">مصاريف انتقال ومواصلات</option>
      <option value="أتعاب خبير">أتعاب خبير منتدب</option>
      <option value="مصاريف تشغيل مكتب">مصاريف تشغيل مكتب (قرطاسية/كهرباء/إلخ)</option>
      <option value="أخرى">أخرى</option>
    `;
  }

  openModal('financialModal');
}

// حفظ معاملة مالية
async function handleFinancialSubmit(e) {
  e.preventDefault();
  
  const id = document.getElementById('fin-id').value;
  const transaction = {
    caseId: Number(document.getElementById('fin-caseId').value),
    amount: Number(document.getElementById('fin-amount').value),
    date: document.getElementById('fin-date').value,
    type: document.getElementById('fin-type').value,
    category: document.getElementById('fin-category').value,
    method: document.getElementById('fin-method').value,
    description: document.getElementById('fin-description').value
  };

  try {
    if (id) {
      transaction.id = Number(id);
      await dbManager.update('financials', transaction);
      showToast("تم تعديث القيد المالي المالي.", "success");
    } else {
      await dbManager.add('financials', transaction);
      showToast("تم حفظ السند المالي بنجاح وإدراجه في الموقف المالي.", "success");
    }
    
    closeModal('financialModal');
    await refreshAllData();
    updateAllViews();
  } catch (error) {
    console.error(error);
    showToast("خطأ أثناء حفظ المعاملة المالية.", "error");
  }
}

// حذف معاملة مالية
async function deleteFinancial(id) {
  if (confirm("هل تود حذف هذا القيد المالي؟ سيترتب عليه تعديل الموقف المالي للمكتب وللقضية.")) {
    try {
      await dbManager.delete('financials', id);
      showToast("تم حذف القيد المالي بنجاح.", "success");
      await refreshAllData();
      updateAllViews();
    } catch (error) {
      console.error(error);
      showToast("خطأ في الحذف المالي.", "error");
    }
  }
}

// طباعة سند القبض / الصرف المالي (A4-mini Preview)
function printInvoicePreview(id) {
  const f = financials.find(item => item.id === id);
  if (!f) return;
  
  const associatedCase = cases.find(c => c.id === f.caseId);
  const clientName = associatedCase 
    ? (clients.find(cl => cl.id === associatedCase.clientId)?.name || 'غير معروف')
    : 'غير معروف';

  // ملء بيانات المعاينة
  document.getElementById('invoice-lawyer-name').innerText = currentOfficeSettings.lawyerName;
  document.getElementById('invoice-lawyer-title').innerText = currentOfficeSettings.lawyerTitle;
  document.getElementById('invoice-lawyer-address').innerText = `العنوان: ${currentOfficeSettings.lawyerAddress}`;
  document.getElementById('invoice-lawyer-phone').innerText = `الهاتف: ${currentOfficeSettings.lawyerPhone}`;

  document.getElementById('invoice-type-title').innerText = f.type === 'دخل' ? "سند قبض أتعاب" : "سند صرف مصاريف ورسوم";
  document.getElementById('invoice-date').innerText = formatDateArabic(f.date);
  document.getElementById('invoice-id').innerText = `#FIN-${f.id.toString().padStart(4, '0')}`;
  
  document.getElementById('invoice-client-name').innerText = clientName;
  document.getElementById('invoice-case-number').innerText = associatedCase 
    ? `${associatedCase.title} (قضية رقم: ${associatedCase.number})` 
    : 'غير مرتبط بقضية محددة';
    
  document.getElementById('invoice-desc').innerText = `${f.category} - ${f.description}`;
  document.getElementById('invoice-pay-method').innerText = f.method;
  document.getElementById('invoice-amount-val').innerText = `${formatCurrency(f.amount)} ج.م`;
  
  // تحويل الأرقام إلى تفقيط عربي بسيط
  document.getElementById('invoice-amount-arabic').innerText = `فقط ${tafqitArabic(f.amount)} جنيه مصري لا غير.`;

  openModal('invoicePrintModal');
}

function printInvoice() {
  const printArea = document.getElementById('invoicePaper');
  printArea.classList.add('print-active-sheet');
  window.print();
  // إزالة الكلاس بعد الانتهاء لإعادة العرض الطبيعي
  setTimeout(() => {
    printArea.classList.remove('print-active-sheet');
  }, 1000);
}

// تفقيط الأعداد البسيط بالعربي لأغراض الفواتير
function tafqitArabic(num) {
  if (num === 0) return 'صفر';
  const units = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
  const tens = ['', 'عشرة', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const hundreds = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
  
  let val = Math.floor(num);
  if (val > 9999) return num.toString(); // خارج نطاق التبسيط يرجع الرقم كبصيغة نصية
  
  let output = '';
  
  // الآف
  if (val >= 1000) {
    const th = Math.floor(val / 1000);
    if (th === 1) output += 'ألف';
    else if (th === 2) output += 'ألفين';
    else output += units[th] + ' آلاف';
    val %= 1000;
    if (val > 0) output += ' و ';
  }
  
  // مئات
  if (val >= 100) {
    const h = Math.floor(val / 100);
    output += hundreds[h];
    val %= 100;
    if (val > 0) output += ' و ';
  }
  
  // آحاد وعشرات
  if (val > 0) {
    if (val < 10) {
      output += units[val];
    } else if (val === 10) {
      output += 'عشرة';
    } else if (val < 20) {
      const u = val % 10;
      output += (u === 1 ? 'أحد' : u === 2 ? 'اثنا' : units[u]) + ' عشر';
    } else {
      const u = val % 10;
      const t = Math.floor(val / 10);
      if (u > 0) {
        output += units[u] + ' و ' + tens[t];
      } else {
        output += tens[t];
      }
    }
  }
  
  return output;
}

// ==========================================================================
// 9. لوحة إدارة المهام (Kanban Board Tasks Logic)
// ==========================================================================
function renderTasks() {
  const todoContainer = document.getElementById('todo-tasks-container');
  const inProgressContainer = document.getElementById('in-progress-tasks-container');
  const doneContainer = document.getElementById('done-tasks-container');
  
  const todoList = tasks.filter(t => t.status === 'todo');
  const inProgressList = tasks.filter(t => t.status === 'in_progress');
  const doneList = tasks.filter(t => t.status === 'done');

  // تحديث شارات العداد بالرأس
  document.getElementById('todo-count').innerText = todoList.length;
  document.getElementById('in-progress-count').innerText = inProgressList.length;
  document.getElementById('done-count').innerText = doneList.length;

  const buildTaskHTML = (t) => `
    <div class="kanban-card" draggable="true" ondragstart="dragTask(event, ${t.id})" id="task-${t.id}">
      <span class="kc-priority ${t.priority === 'عاجلة' ? 'urgent' : 'normal'}">${t.priority}</span>
      <h4 class="kc-title">${t.title}</h4>
      ${t.details ? `<p class="kc-details">${t.details}</p>` : ''}
      <div class="kc-footer">
        <div class="kc-date">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:12px;height:12px;">
            <circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>
          </svg>
          <span class="text-outfit">${t.dueDate ? formatDateArabic(t.dueDate) : 'بدون تاريخ'}</span>
        </div>
        <button class="kc-actions-btn" onclick="deleteTask(${t.id})" title="حذف المهمة">&times;</button>
      </div>
    </div>
  `;

  todoContainer.innerHTML = todoList.map(buildTaskHTML).join('');
  inProgressContainer.innerHTML = inProgressList.map(buildTaskHTML).join('');
  doneContainer.innerHTML = doneList.map(buildTaskHTML).join('');
}

// حفظ مهمة
async function handleTaskSubmit(e) {
  e.preventDefault();
  
  const id = document.getElementById('task-id').value;
  const status = document.getElementById('task-status').value;
  
  const newTask = {
    title: document.getElementById('task-title').value,
    dueDate: document.getElementById('task-dueDate').value,
    priority: document.getElementById('task-priority').value,
    details: document.getElementById('task-details').value,
    status: status
  };

  try {
    if (id) {
      newTask.id = Number(id);
      await dbManager.update('tasks', newTask);
      showToast("تم تحديث المهمة.", "success");
    } else {
      await dbManager.add('tasks', newTask);
      showToast("تم إضافة مهمة جديدة للوحة الكانبان.", "success");
    }
    
    closeModal('taskModal');
    document.getElementById('taskForm').reset();
    await refreshAllData();
    updateAllViews();
  } catch (error) {
    console.error(error);
    showToast("خطأ في حفظ المهمة.", "error");
  }
}

// حذف مهمة
async function deleteTask(id) {
  if (confirm("هل تريد حذف هذه المهمة من اللوحة؟")) {
    try {
      await dbManager.delete('tasks', id);
      showToast("تم حذف المهمة.", "success");
      await refreshAllData();
      updateAllViews();
    } catch (error) {
      console.error(error);
      showToast("فشل حذف المهمة.", "error");
    }
  }
}

// إعداد سحب وإفلات المهام بالكانبان
function setupKanbanDragAndDrop() {
  // للتسهيل، نعتمد على استدعاءات HTML المباشرة في index.html باستخدام allowDrop و dropTask
}

function allowDrop(ev) {
  ev.preventDefault();
}

function dragTask(ev, taskId) {
  ev.dataTransfer.setData("taskId", taskId);
}

async function dropTask(ev, targetStatus) {
  ev.preventDefault();
  const id = ev.dataTransfer.getData("taskId");
  const task = tasks.find(t => t.id === Number(id));
  
  if (task && task.status !== targetStatus) {
    task.status = targetStatus;
    try {
      await dbManager.update('tasks', task);
      showToast("تم نقل المهمة وتحديث حالتها.", "success");
      await refreshAllData();
      updateAllViews();
    } catch (error) {
      console.error(error);
      showToast("فشل نقل وتحديث حالة المهمة.", "error");
    }
  }
}

// ==========================================================================
// 10. منشئ العقود والمستندات القانونية (Document Generator Logic)
// ==========================================================================
function loadDocumentTemplate() {
  const templateType = document.getElementById('docTemplateSelect').value;
  const fieldsContainer = document.getElementById('dynamic-template-fields');
  
  // بناء بيانات هيدر ورأس المكتب
  document.getElementById('print-header-lawyer').innerText = currentOfficeSettings.lawyerName;
  document.getElementById('print-header-address').innerText = `العنوان: ${currentOfficeSettings.lawyerAddress}`;
  document.getElementById('print-header-phone').innerText = `الهاتف: ${currentOfficeSettings.lawyerPhone}`;

  let fieldsHTML = '';
  
  if (templateType === 'contract') {
    fieldsHTML = `
      <div class="form-group">
        <label>اسم الطرف الأول (المحامي)</label>
        <input type="text" id="df-lawyer" class="input-control" value="${currentOfficeSettings.lawyerName}" oninput="updateDocumentPreview()">
      </div>
      <div class="form-group">
        <label>اسم الطرف الثاني (الموكل)</label>
        <input type="text" id="df-client" class="input-control" placeholder="اسم الموكل بالكامل" oninput="updateDocumentPreview()">
      </div>
      <div class="form-group">
        <label>رقم القضية / موضوع الخلاف</label>
        <input type="text" id="df-case" class="input-control" placeholder="مثال: دعوى فسخ عقد إيجار" oninput="updateDocumentPreview()">
      </div>
      <div class="form-group">
        <label>إجمالي قيمة الأتعاب المتفق عليها (ج.م)</label>
        <input type="number" id="df-fees" class="input-control text-outfit" placeholder="0.00" oninput="updateDocumentPreview()">
      </div>
      <div class="form-group">
        <label>الدفعة المقدمة المسددة (ج.م)</label>
        <input type="number" id="df-advance" class="input-control text-outfit" placeholder="0.00" oninput="updateDocumentPreview()">
      </div>
    `;
  } else if (templateType === 'power_of_attorney') {
    fieldsHTML = `
      <div class="form-group">
        <label>الموكل (الموكل بالتوكيل)</label>
        <input type="text" id="df-client" class="input-control" placeholder="اسم الموكل بالكامل" oninput="updateDocumentPreview()">
      </div>
      <div class="form-group">
        <label>الرقم القومي للموكل</label>
        <input type="text" id="df-nationalId" class="input-control text-outfit" placeholder="2901xxxxxxxxxx" oninput="updateDocumentPreview()">
      </div>
      <div class="form-group">
        <label>الوكيل (الأستاذ المحامي)</label>
        <input type="text" id="df-lawyer" class="input-control" value="${currentOfficeSettings.lawyerName}" oninput="updateDocumentPreview()">
      </div>
      <div class="form-group">
        <label>درجة القيد والنقابة</label>
        <input type="text" id="df-lawyerTitle" class="input-control" value="${currentOfficeSettings.lawyerTitle}" oninput="updateDocumentPreview()">
      </div>
      <div class="form-group">
        <label>نطاق التوكيل والمحكمة المختصة</label>
        <input type="text" id="df-court" class="input-control" placeholder="مثال: محاكم مجلس الدولة بكافة دوائرها" oninput="updateDocumentPreview()">
      </div>
    `;
  } else if (templateType === 'lawsuit_brief') {
    fieldsHTML = `
      <div class="form-group">
        <label>اسم المدعي (الموكل)</label>
        <input type="text" id="df-plaintiff" class="input-control" placeholder="اسم المدعي" oninput="updateDocumentPreview()">
      </div>
      <div class="form-group">
        <label>محل إقامة المدعي المختور</label>
        <input type="text" id="df-plaintiffAddr" class="input-control" placeholder="محل إقامة المدعي" oninput="updateDocumentPreview()">
      </div>
      <div class="form-group">
        <label>اسم المدعى عليه (الخصم)</label>
        <input type="text" id="df-defendant" class="input-control" placeholder="اسم المدعى عليه" oninput="updateDocumentPreview()">
      </div>
      <div class="form-group">
        <label>محل إقامة المدعى عليه</label>
        <input type="text" id="df-defendantAddr" class="input-control" placeholder="عنوان الخصم بالتفصيل" oninput="updateDocumentPreview()">
      </div>
      <div class="form-group">
        <label>المحكمة المختصة بنظر الدعوى</label>
        <input type="text" id="df-court" class="input-control" placeholder="مثال: محكمة أسرة الجيزة - الدائرة 3" oninput="updateDocumentPreview()">
      </div>
      <div class="form-group">
        <label>موضوع ومطالبات صحيفة الدعوى</label>
        <textarea id="df-subject" class="input-control textarea-control" rows="3" placeholder="وقائع الدعوى والمطالبات الختامية..." oninput="updateDocumentPreview()"></textarea>
      </div>
    `;
  }

  fieldsContainer.innerHTML = fieldsHTML;
  updateDocumentPreview();
}

function updateDocumentPreview() {
  const templateType = document.getElementById('docTemplateSelect').value;
  const printBody = document.getElementById('printDocumentBody');
  
  if (templateType === 'contract') {
    const lawyer = document.getElementById('df-lawyer')?.value || '..........';
    const clientName = document.getElementById('df-client')?.value || '..........';
    const caseTitle = document.getElementById('df-case')?.value || '..........';
    const fees = document.getElementById('df-fees')?.value || '0';
    const advance = document.getElementById('df-advance')?.value || '0';
    const rest = Number(fees) - Number(advance);

    printBody.innerHTML = `
      <h1>عقـــــد اتفــــاق على أتعــــاب محامــــاة</h1>
      <p style="margin-bottom:15px;">إنه في يوم <strong>${new Date().toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</strong>، تم الاتفاق والتعاقد بين كل من:</p>
      
      <p><strong>أولاً:</strong> الأستاذ/ <strong>${lawyer}</strong> - المحامي المقيم في ${currentOfficeSettings.lawyerAddress} (ويُشار إليه في هذا العقد بـ <strong>الطرف الأول</strong>).</p>
      <br>
      <p><strong>ثانياً:</strong> السيد/ة/ <strong>${clientName}</strong> - المقيم في .................................... (ويُشار إليه في هذا العقد بـ <strong>الطرف الثاني</strong>).</p>
      
      <h3 style="margin:20px 0 10px 0;">تمهيـــد العقـــد:</h3>
      <p>حيث أن الطرف الثاني يرغب في توكيل الطرف الأول للمرافعة والدفاع عنه في القضية أو النزاع المتعلق بـ (<strong>${caseTitle}</strong>)، وحيث لاقى ذلك قبولاً لدى الطرف الأول، فقد اتفقا وتراضيا على ما يلي:</p>
      
      <ol style="margin-right:20px; line-height:2;">
        <li>يُعتبر التمهيد السابق جزءاً لا يتجزأ من هذا العقد ومفسراً لبنوده.</li>
        <li>يلتزم الطرف الأول (المحامي) ببذل العناية المهنية اللازمة قانوناً للدفاع عن مصالح الطرف الثاني في موضوع النزاع المذكور.</li>
        <li>اتفق الطرفان على أن تكون القيمة الإجمالية لأتعاب الطرف الأول لقاء قيامه بهذه المهام هي مبلغ وقدره <strong>${fees} ج.م</strong> (فقط ${tafqitArabic(fees)} جنيه مصري لا غير).</li>
        <li>قام الطرف الثاني بسداد دفعة مقدمة قدرها <strong>${advance} ج.م</strong> عند التوقيع على هذا العقد، ويتبقى مبلغ وقدره <strong>${rest} ج.م</strong> يُسدد عند انتهاء القضية أو صدور حكم تمهيدي/نهائي.</li>
        <li>يتحمل الطرف الثاني كافة الرسوم القضائية ومصاريف الانتقال وتصوير المستندات والرسوم الحكومية اللازمة لسير الدعوى.</li>
      </ol>
    `;
  } else if (templateType === 'power_of_attorney') {
    const clientName = document.getElementById('df-client')?.value || '..........';
    const nationalId = document.getElementById('df-nationalId')?.value || '..........';
    const lawyer = document.getElementById('df-lawyer')?.value || '..........';
    const title = document.getElementById('df-lawyerTitle')?.value || '..........';
    const court = document.getElementById('df-court')?.value || '..........';

    printBody.innerHTML = `
      <h1>عقد توكيـــل خـــاص في القضايـــا والمرافعـــات</h1>
      <p style="margin-bottom:20px;">أقر أنا الموقع أدناه السيد/ <strong>${clientName}</strong>، وأحمل بطاقة الرقم القومي رقم <strong>${nationalId}</strong>، بكامل أهليتي القانونية والشرعية للتصرف والتعاقد:</p>
      
      <p>بأنني قد وكلت وأقمت الأستاذ/ <strong>${lawyer}</strong> - <strong>${title}</strong>، لينوب عني ويمثلني في الحضور، وتقديم المذكرات والمرافعة والمدافعة في كافة القضايا والدعاوى المقامة مني أو ضدي أمام <strong>${court}</strong>.</p>
      
      <h3 style="margin:20px 0 10px 0;">نطـــاق وحدود التوكيـــل:</h3>
      <p>للأستاذ الوكيل الحق في التوقيع على صحف الدعاوى والطلبات، والحضور أمام هيئات المحاكم بمختلف درجاتها، والنيابة العامة، ومراكز الشرطة، وهيئة تحكيم النزاعات، وتقديم المستندات والطعن بالتزوير واستلام الأحكام والقرارات نيابة عني. ولا يبيح هذا التوكيل للوكيل الإبراء أو التنازل أو الصلح أو قبض الأموال والمستحقات إلا بموجب إذن كتابي خاص أو توكيل رسمي عام موثق.</p>
      <br>
      <p>وهذا توكيل مني وتفويض بذلك للعمل بموجبه قانوناً وبذل الجهد المهني اللازم للعدالة.</p>
    `;
  } else if (templateType === 'lawsuit_brief') {
    const plaintiff = document.getElementById('df-plaintiff')?.value || '..........';
    const plaintiffAddr = document.getElementById('df-plaintiffAddr')?.value || '..........';
    const defendant = document.getElementById('df-defendant')?.value || '..........';
    const defendantAddr = document.getElementById('df-defendantAddr')?.value || '..........';
    const court = document.getElementById('df-court')?.value || '..........';
    const subject = document.getElementById('df-subject')?.value || '..........';

    printBody.innerHTML = `
      <h1>صحيـــفة افتتـــاح دعـــوى قضائيـــة</h1>
      <p style="margin-bottom:15px;">بناءً على طلب السيد/ <strong>${plaintiff}</strong> - المقيم في <strong>${plaintiffAddr}</strong>، ومحله المختار مكتب الأستاذ/ <strong>${currentOfficeSettings.lawyerName}</strong> المحامي بـ ${currentOfficeSettings.lawyerAddress}.</p>
      
      <p>أنا ............................... معاون التنفيذ بمحكمة <strong>${court}</strong> قد انتقلت وأعلنت:</p>
      <p>السيد/ <strong>${defendant}</strong> - المقيم في <strong>${defendantAddr}</strong>، مخاطباً مع: .......................................</p>
      
      <h3 style="margin:20px 0 10px 0; text-align:center;">الموضــــوع</h3>
      <p style="text-indent: 30px; line-height:2;">${subject.replace(/\n/g, '<br>')}</p>
      
      <h3 style="margin:20px 0 10px 0; text-align:center;">بنــــاءً عليــــه</h3>
      <p>أنا معاون التنفيذ سالف الذكر قد انتقلت في تاريخه إلى محل إقامة المعلن إليه وأعلنته بصورة من هذه الصحيفة وكلفته بالحضور أمام محكمة <strong>${court}</strong> الكائن مقرها بـ ............................... وذلك بجلستها التي ستنعقد علناً في تمام الساعة التاسعة من صباح يوم ............. الموافق .../.../....... ليسمع المعلن إليه الحكم بالطلبات الواردة بصدر هذه الصحيفة والمصاريف ومقابل أتعاب المحاماة.</p>
    `;
  }
}

function printGeneratedDocument() {
  const paper = document.getElementById('documentPaper');
  paper.classList.add('print-active-sheet');
  window.print();
  setTimeout(() => {
    paper.classList.remove('print-active-sheet');
  }, 1000);
}

function exportDocumentToWord() {
  const templateSelect = document.getElementById('docTemplateSelect');
  const templateName = templateSelect.options[templateSelect.selectedIndex].text;
  
  const printBody = document.getElementById('printDocumentBody');
  if (!printBody) return;

  const contentHTML = printBody.innerHTML;
  
  // بناء ملف HTML متوافق مع خيارات الفتح والقراءة الافتراضية لـ Microsoft Word لضمان الاتجاه من اليمين لليسار والتنسيق العربي
  const pageHTML = `
    <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
    <head>
      <meta charset="utf-8">
      <title>${templateName}</title>
      <!--[if gte mso 9]>
      <xml>
        <w:WordDocument>
          <w:View>Print</w:View>
          <w:Zoom>100</w:Zoom>
          <w:DoNotOptimizeForBrowser/>
        </w:WordDocument>
      </xml>
      <![endif]-->
      <style>
        body {
          font-family: 'Cairo', 'Arial', sans-serif;
          direction: rtl;
          text-align: right;
        }
        h1 {
          font-size: 18pt;
          text-align: center;
          margin-bottom: 24pt;
          font-weight: bold;
        }
        h3 {
          font-size: 14pt;
          margin-top: 18pt;
          margin-bottom: 6pt;
          font-weight: bold;
        }
        p {
          font-size: 12pt;
          line-height: 1.6;
          margin-bottom: 12pt;
        }
        ol, ul {
          margin-right: 24pt;
          font-size: 12pt;
          line-height: 1.6;
        }
        li {
          margin-bottom: 6pt;
        }
      </style>
    </head>
    <body>
      ${contentHTML}
    </body>
    </html>
  `;

  const blob = new Blob(['\ufeff' + pageHTML], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${templateName}_${new Date().toISOString().split('T')[0]}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast("تم تصدير مستند Word بنجاح.", "success");
}

// ==========================================================================
// 11. تبويب الإعدادات والنسخ الاحتياطي وحفظ البيانات (Settings & Backup)
// ==========================================================================

// حفظ بيانات المكتب العامة
async function saveOfficeSettings(e) {
  e.preventDefault();
  
  const lawyerName = document.getElementById('setting-lawyerName').value;
  const lawyerTitle = document.getElementById('setting-lawyerTitle').value;
  const lawyerPhone = document.getElementById('setting-lawyerPhone').value;
  const lawyerEmail = document.getElementById('setting-lawyerEmail').value;
  const lawyerAddress = document.getElementById('setting-lawyerAddress').value;

  try {
    await dbManager.setSetting('lawyerName', lawyerName);
    await dbManager.setSetting('lawyerTitle', lawyerTitle);
    await dbManager.setSetting('lawyerPhone', lawyerPhone);
    await dbManager.setSetting('lawyerEmail', lawyerEmail);
    await dbManager.setSetting('lawyerAddress', lawyerAddress);
    
    // تحديث قيم الذاكرة الحية
    currentOfficeSettings = { lawyerName, lawyerTitle, lawyerPhone, lawyerEmail, lawyerAddress };
    
    // تحديث شعار المحامي (الاسم + الصفة + الحرف الأول) في الهيدر فور الحفظ
    updateHeaderProfile(lawyerName, lawyerTitle);
    
    showToast("تم تحديث معلومات مكتب المحاماة بنجاح.", "success");
    updateAllViews();
  } catch (error) {
    console.error(error);
    showToast("خطأ أثناء حفظ الإعدادات.", "error");
  }
}

// تصدير قاعدة البيانات كملف JSON للنسخ الاحتياطي
async function exportDatabaseBackup() {
  try {
    const backupData = {
      clients: await dbManager.getAll('clients'),
      cases: await dbManager.getAll('cases'),
      sessions: await dbManager.getAll('sessions'),
      financials: await dbManager.getAll('financials'),
      tasks: await dbManager.getAll('tasks'),
      settings: [
        { key: 'lawyerName', value: currentOfficeSettings.lawyerName },
        { key: 'lawyerTitle', value: currentOfficeSettings.lawyerTitle },
        { key: 'lawyerPhone', value: currentOfficeSettings.lawyerPhone },
        { key: 'lawyerEmail', value: currentOfficeSettings.lawyerEmail },
        { key: 'lawyerAddress', value: currentOfficeSettings.lawyerAddress }
      ]
    };

    const jsonString = JSON.stringify(backupData, null, 2);
    const blob = new Blob([jsonString], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `LawOffice_Backup_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    showToast("تم تصدير ملف النسخة الاحتياطية بنجاح إلى جهازك.", "success");
  } catch (error) {
    console.error(error);
    showToast("فشل تصدير البيانات.", "error");
  }
}

// تشغيل رفع الملف لاستعادة النسخة الاحتياطية
function triggerFileInput() {
  document.getElementById('backupFileInput').click();
}

// استيراد قاعدة البيانات من ملف JSON
async function importDatabaseBackup(e) {
  const file = e.target.files[0];
  if (!file) return;

  if (confirm("تحذير: استيراد النسخة الاحتياطية سيقوم بمسح البيانات الحالية واستبدالها ببيانات الملف. هل تود الاستمرار؟")) {
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const importedData = JSON.parse(event.target.result);
        
        // التحقق من صحة الملف المستورد
        if (!importedData.clients || !importedData.cases || !importedData.sessions || !importedData.financials || !importedData.tasks) {
          throw new Error("بنية الملف غير متوافقة مع قاعدة بيانات البرنامج.");
        }

        // مسح قاعدة البيانات الحالية
        await dbManager.clearAll();
        
        // استعادة البيانات المستوردة جدولاً تلو الآخر
        for (const c of importedData.clients) await dbManager.add('clients', c);
        for (const cs of importedData.cases) await dbManager.add('cases', cs);
        for (const s of importedData.sessions) await dbManager.add('sessions', s);
        for (const f of importedData.financials) await dbManager.add('financials', f);
        for (const t of importedData.tasks) await dbManager.add('tasks', t);
        
        // استعادة الإعدادات العامة
        if (importedData.settings) {
          for (const set of importedData.settings) {
            await dbManager.setSetting(set.key, set.value);
          }
        }

        showToast("تهانينا! تم استعادة النسخة الاحتياطية للبيانات بالكامل.", "success");
        
        // إعادة تحميل البيانات وإعادة بناء الواجهة بالكامل
        await loadSettings();
        await refreshAllData();
        updateAllViews();
        
        // إعادة تعيين قيمة مدخل الملف لمنع تكرار الحدث بلا تغيير
        document.getElementById('backupFileInput').value = '';
      } catch (error) {
        console.error(error);
        alert("خطأ أثناء استيراد البيانات: " + error.message);
        showToast("فشل استيراد النسخة الاحتياطية لتلف بنية الملف.", "error");
      }
    };
    reader.readAsText(file);
  } else {
    document.getElementById('backupFileInput').value = '';
  }
}

// مسح وتهيئة كافة البيانات من البرنامج
async function confirmResetDatabase() {
  if (confirm("تنبيه خطير جداً: هل تريد حقاً مسح كافة بيانات المكتب والعملاء والقضايا من جهازك بالكامل؟ لا يمكن التراجع عن هذا الإجراء مطلقاً.")) {
    if (confirm("هل قمت بعمل نسخة احتياطية أولاً؟ للتمشية اضغط 'موافق' للمسح النهائي.")) {
      try {
        await dbManager.clearAll();
        showToast("تم تهيئة قاعدة البيانات ومسح كل السجلات بنجاح.", "success");
        
        // إعادة تعيين إعدادات المكتب الافتراضية
        await loadSettings();
        await refreshAllData();
        updateAllViews();
      } catch (error) {
        console.error(error);
        showToast("فشل تهيئة قاعدة البيانات.", "error");
      }
    }
  }
}

// ==========================================================================
// 12. وظائف واجهة المستخدم المساعدة (UI Helpers & Dropdowns)
// ==========================================================================

// ملء قوائم الاختيار (Dropdowns) بالبيانات المتاحة
function populateDropdowns() {
  // 1. ملء قائمة اختيار الموكلين عند إضافة قضية جديدة
  const caseClientSelect = document.getElementById('case-clientId');
  caseClientSelect.innerHTML = `<option value="">اختر الموكل...</option>` + 
    clients.map(cl => `<option value="${cl.id}">${cl.name}</option>`).join('');

  // 2. ملء قائمة اختيار القضايا عند جدولة جلسة محكمة
  const sessionCaseSelect = document.getElementById('session-caseId');
  const activeCases = cases.filter(c => c.status !== 'مغلقة');
  sessionCaseSelect.innerHTML = `<option value="">اختر القضية...</option>` + 
    activeCases.map(c => `<option value="${c.id}">${c.title} (رقم: ${c.number})</option>`).join('');

  // 3. ملء قائمة اختيار القضايا عند تسجيل حركة مالية (سواء قبض أو صرف)
  const finCaseSelect = document.getElementById('fin-caseId');
  finCaseSelect.innerHTML = `<option value="">اختر القضية...</option>` + 
    cases.map(c => `<option value="${c.id}">${c.title} (رقم: ${c.number})</option>`).join('');

  // 4. ملء قائمة التصفية في صفحة المالية بالكلاب
  const finCaseFilter = document.getElementById('finCaseFilter');
  finCaseFilter.innerHTML = `<option value="">كل القضايا</option>` + 
    cases.map(c => `<option value="${c.id}">${c.title}</option>`).join('');

  // 5. ملء أنواع القضايا في النماذج والفلاتر
  const caseTypeFilter = document.getElementById('caseTypeFilter');
  if (caseTypeFilter) {
    caseTypeFilter.innerHTML = `<option value="">كل أنواع القضايا</option>` +
      caseTypes.map(t => `<option value="${t}">${t}</option>`).join('');
  }
  const caseTypeSelect = document.getElementById('case-type');
  if (caseTypeSelect) {
    caseTypeSelect.innerHTML = caseTypes.map(t => `<option value="${t}">${t}</option>`).join('');
  }

  // 6. ملء حالات القضايا في النماذج والفلاتر
  const caseStatusFilter = document.getElementById('caseStatusFilter');
  if (caseStatusFilter) {
    caseStatusFilter.innerHTML = `<option value="">كل الحالات</option>` +
      caseStatuses.map(s => `<option value="${s}">${s}</option>`).join('');
  }
  const caseStatusSelect = document.getElementById('case-status');
  if (caseStatusSelect) {
    caseStatusSelect.innerHTML = caseStatuses.map(s => `<option value="${s}">${s}</option>`).join('');
  }

  // 7. ملء حالات الجلسات في النماذج والفلاتر
  const sessionStatusFilter = document.getElementById('sessionStatusFilter');
  if (sessionStatusFilter) {
    sessionStatusFilter.innerHTML = `<option value="">كل الحالات</option>` +
      sessionStatuses.map(s => `<option value="${s}">${s}</option>`).join('');
  }
  const sessionStatusSelect = document.getElementById('session-status');
  if (sessionStatusSelect) {
    sessionStatusSelect.innerHTML = sessionStatuses.map(s => `<option value="${s}">${s}</option>`).join('');
  }
}

// فتح نافذة منبثقة
function openModal(modalId) {
  // ملء بيانات المكتب وقضايا dropdown المحدثة
  populateDropdowns();
  
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.add('open');
  }
}

// إغلاق نافذة منبثقة
function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.remove('open');
  }
  
  // إعادة تعيين العناوين الافتراضية للنماذج في حال كانت نافذة إضافة/تعديل
  if (modalId === 'clientModal') {
    document.getElementById('clientModalTitle').innerText = "إضافة عميل جديد";
    document.getElementById('client-id').value = '';
    document.getElementById('clientForm').reset();
  }
  if (modalId === 'caseModal') {
    document.getElementById('caseModalTitle').innerText = "إضافة قضية جديدة";
    document.getElementById('case-id').value = '';
    document.getElementById('caseForm').reset();
  }
  if (modalId === 'sessionModal') {
    document.getElementById('sessionModalTitle').innerText = "جدولة جلسة محكمة جديدة";
    document.getElementById('session-id').value = '';
    document.getElementById('sessionForm').reset();
  }
  if (modalId === 'financialModal') {
    document.getElementById('fin-id').value = '';
    document.getElementById('financialForm').reset();
  }
  if (modalId === 'taskModal') {
    document.getElementById('taskModalTitle').innerText = "إضافة مهمة عمل جديدة";
    document.getElementById('task-id').value = '';
    document.getElementById('task-status').value = 'todo';
    document.getElementById('taskForm').reset();
  }
}

// إعداد الوضع المظلم / الفاتح (Theme Toggle)
function setupTheme() {
  const toggleBtn = document.getElementById('themeToggle');
  const body = document.body;
  const sunIcon = toggleBtn.querySelector('.sun-icon');
  const moonIcon = toggleBtn.querySelector('.moon-icon');
  const themeText = toggleBtn.querySelector('.theme-text');

  // قراءة المظهر المخزن مسبقاً
  const savedTheme = localStorage.getItem('theme') || 'dark';
  if (savedTheme === 'light') {
    body.classList.remove('dark-theme');
    body.classList.add('light-theme');
    sunIcon.style.display = 'none';
    moonIcon.style.display = 'block';
    themeText.innerText = 'الوضع الفاتح';
  }

  toggleBtn.addEventListener('click', () => {
    if (body.classList.contains('dark-theme')) {
      body.classList.remove('dark-theme');
      body.classList.add('light-theme');
      sunIcon.style.display = 'none';
      moonIcon.style.display = 'block';
      themeText.innerText = 'الوضع الفاتح';
      localStorage.setItem('theme', 'light');
    } else {
      body.classList.remove('light-theme');
      body.classList.add('dark-theme');
      sunIcon.style.display = 'block';
      moonIcon.style.display = 'none';
      themeText.innerText = 'الوضع الداكن';
      localStorage.setItem('theme', 'dark');
    }
    
    // إعادة رسم الرسم البياني المالي لتحديث ألوان الخطوط المتجانسة
    if (currentView === 'dashboard') {
      drawFinancialChart();
    }
  });
}

// إرسال تنبيهات مؤقتة للمستخدم (Toast Notifications)
function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  
  // تخصيص الأيقونة تبعاً للنوع
  let iconSVG = '';
  if (type === 'success') {
    iconSVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:20px;height:20px;color:var(--success);"><polyline points="20 6 9 17 4 12"/></svg>`;
  } else if (type === 'error') {
    iconSVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:20px;height:20px;color:var(--danger);"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
  } else {
    iconSVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:20px;height:20px;color:var(--warning);"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;
  }

  toast.innerHTML = `
    ${iconSVG}
    <span>${message}</span>
  `;

  container.appendChild(toast);

  // إزالة التنبيه بعد 3.5 ثوانٍ
  setTimeout(() => {
    toast.remove();
  }, 3500);
}

// تنسيق المبالغ المالية
function formatCurrency(amount) {
  return Number(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// تنسيق التواريخ بشكل عربي مقروء (مثال: 29 مايو 2026)
function formatDateArabic(dateString) {
  if (!dateString) return '';
  const d = new Date(dateString);
  const options = { day: 'numeric', month: 'long', year: 'numeric' };
  return d.toLocaleDateString('ar-EG', options);
}

// نظام نبضات القلب (Heartbeat) لإبقاء خادم التشغيل المحلي نشطاً
if (window.location.protocol.startsWith('http')) {
  setInterval(() => {
    fetch('/heartbeat').catch(() => {});
  }, 2000);
}

// ==========================================================================
// 13. إدارة ملفات ومستندات القضايا (Case Attachments Helpers)
// ==========================================================================

async function uploadCaseFile(event) {
  const file = event.target.files[0];
  if (!file) return;

  if (!activeCaseId) {
    showToast("خطأ: لم يتم تحديد القضية النشطة لتخزين الملف.", "error");
    return;
  }

  const attachmentItem = {
    caseId: Number(activeCaseId),
    name: file.name,
    type: file.type,
    size: file.size,
    data: file, // تخزين كائن File/Blob مباشرة في IndexedDB
    date: new Date().toISOString().split('T')[0]
  };

  try {
    await dbManager.add('attachments', attachmentItem);
    showToast("تمت إضافة المستند بنجاح لمحفظة القضية.", "success");
    event.target.value = ''; // إفراغ خانة الملفات بعد الرفع الناجح
    await renderCaseAttachments(activeCaseId);
  } catch (error) {
    console.error("فشل رفع وحفظ الملف:", error);
    showToast("خطأ أثناء حفظ الملف في قاعدة البيانات.", "error");
  }
}

async function renderCaseAttachments(caseId) {
  const container = document.getElementById('detail-attachments-list');
  if (!container) return;

  try {
    const allAttachments = await dbManager.getAll('attachments');
    const caseAttachments = allAttachments.filter(att => att.caseId === caseId);

    if (caseAttachments.length === 0) {
      container.innerHTML = `<div style="font-size:0.8rem; color:var(--text-muted); text-align:center; padding:10px;">لا توجد مستندات مرفوعة لهذه القضية.</div>`;
      return;
    }

    container.innerHTML = caseAttachments.map(att => {
      const sizeFormatted = formatFileSize(att.size);
      return `
        <div class="attachment-item" style="display: flex; justify-content: space-between; align-items: center; padding: 8px 12px; background: rgba(255,255,255,0.03); border: 1px solid var(--border-color); border-radius: var(--border-radius-md);">
          <div style="display: flex; align-items: center; gap: 8px; overflow: hidden; max-width: 70%;">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 16px; height: 16px; color: var(--accent-gold); flex-shrink: 0;">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
            </svg>
            <span style="font-size: 0.82rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${att.name}">${att.name}</span>
            <span class="text-outfit" style="font-size: 0.72rem; color: var(--text-muted); flex-shrink: 0;">(${sizeFormatted})</span>
          </div>
          <div style="display: flex; gap: 6px; flex-shrink: 0;">
            <button class="btn btn-outline btn-sm" style="padding: 2px 6px; font-size: 0.7rem;" onclick="downloadAttachment(${att.id})">تحميل</button>
            <button class="btn btn-danger btn-sm" style="padding: 2px 6px; font-size: 0.7rem; background-color: var(--danger); border: none;" onclick="deleteAttachment(${att.id})">حذف</button>
          </div>
        </div>
      `;
    }).join('');
  } catch (error) {
    console.error("خطأ أثناء جلب ورسم المرفقات:", error);
    container.innerHTML = `<div style="font-size:0.8rem; color:var(--danger); text-align:center; padding:10px;">فشل تحميل المرفقات.</div>`;
  }
}

async function downloadAttachment(id) {
  try {
    const attachment = await dbManager.getById('attachments', id);
    if (!attachment) {
      showToast("المستند غير موجود أو تالف.", "error");
      return;
    }

    const url = URL.createObjectURL(attachment.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = attachment.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("بدء تحميل الملف...", "success");
  } catch (error) {
    console.error("خطأ أثناء تحميل الملف المرفق:", error);
    showToast("فشل في تحميل الملف.", "error");
  }
}

async function deleteAttachment(id) {
  if (confirm("هل أنت متأكد من رغبتك في حذف هذا المستند من محفظة القضية نهائياً؟")) {
    try {
      await dbManager.delete('attachments', id);
      showToast("تم حذف المستند بنجاح.", "success");
      if (activeCaseId) {
        await renderCaseAttachments(activeCaseId);
      }
    } catch (error) {
      console.error("خطأ أثناء حذف الملف:", error);
      showToast("فشل حذف المستند.", "error");
    }
  }
}

function formatFileSize(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

// ==========================================================================
// 14. دوال تصدير البيانات إلى ملفات Excel/CSV (Excel/CSV Export)
// ==========================================================================

function exportCasesCSV() {
  if (cases.length === 0) {
    showToast("لا توجد قضايا لتصديرها.", "warning");
    return;
  }

  const headers = ["رقم القضية", "عنوان وموضوع القضية", "نوع القضية", "الموكل", "المحكمة/الدائرة", "الحالة", "تاريخ البدء"];
  const rows = cases.map(c => {
    const client = clients.find(cl => cl.id === c.clientId);
    const clientName = client ? client.name : 'غير محدد';
    return [
      c.number,
      c.title,
      c.type,
      clientName,
      c.court,
      c.status,
      c.startDate || '--'
    ];
  });

  downloadCSV(headers, rows, `قضايا_المكتب_${new Date().toISOString().split('T')[0]}.csv`);
}

function exportClientsCSV() {
  if (clients.length === 0) {
    showToast("لا يوجد موكلون لتصديرهم.", "warning");
    return;
  }

  const headers = ["الاسم بالكامل", "الهاتف", "الرقم القومي / الهوية", "البريد الإلكتروني", "العنوان", "ملاحظات", "إجمالي القضايا"];
  const rows = clients.map(cl => {
    const clientCases = cases.filter(c => c.clientId === cl.id);
    return [
      cl.name,
      cl.phone,
      cl.nationalId || '--',
      cl.email || '--',
      cl.address || '--',
      cl.notes || '--',
      clientCases.length
    ];
  });

  downloadCSV(headers, rows, `موكلين_المكتب_${new Date().toISOString().split('T')[0]}.csv`);
}

function exportFinancialsCSV() {
  if (financials.length === 0) {
    showToast("لا توجد حركات مالية لتصديرها.", "warning");
    return;
  }

  const headers = ["التاريخ", "القضية", "نوع العملية", "البند والبيان", "طريقة الدفع", "المبلغ (ج.م)"];
  const rows = financials.map(f => {
    const associatedCase = cases.find(c => c.id === f.caseId);
    const caseTitle = associatedCase ? associatedCase.title : 'غير مرتبط بقضية';
    const typeLabel = f.type === 'دخل' ? 'إيراد (أتعاب)' : 'مصروف (رسوم)';
    return [
      f.date,
      caseTitle,
      typeLabel,
      f.description,
      f.method,
      f.amount
    ];
  });

  downloadCSV(headers, rows, `المالية_${new Date().toISOString().split('T')[0]}.csv`);
}

function downloadCSV(headers, rows, filename) {
  const formatCell = cell => {
    if (cell === null || cell === undefined) return '';
    const cellStr = String(cell);
    if (cellStr.includes(',') || cellStr.includes('"') || cellStr.includes('\n') || cellStr.includes('\r')) {
      return `"${cellStr.replace(/"/g, '""')}"`;
    }
    return cellStr;
  };

  const headerLine = headers.map(formatCell).join(',');
  const rowLines = rows.map(row => row.map(formatCell).join(','));
  // استخدام علامة الترتيب البايتي (BOM) لضمان فهم ملف CSV كـ UTF-8 باللغة العربية في برنامج Excel
  const csvContent = "\ufeff" + [headerLine, ...rowLines].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast("تم تصدير الملف بنجاح.", "success");
}

// ==========================================================================
// 15. دوال لوائح الحالات والتصنيفات الديناميكية (Dynamic Classifications)
// ==========================================================================

async function loadClassifications() {
  try {
    // 1. أنواع القضايا
    let types = await dbManager.getSetting('caseTypes');
    if (!types) {
      caseTypes = ["مدني", "جنائي", "أحوال شخصية", "تجاري", "عمالي", "إداري", "أخرى"];
      await dbManager.setSetting('caseTypes', JSON.stringify(caseTypes));
    } else {
      caseTypes = JSON.parse(types);
    }

    // 2. حالات القضايا
    let statuses = await dbManager.getSetting('caseStatuses');
    if (!statuses) {
      caseStatuses = ["جديدة", "قيد النظر", "مستأنفة", "مغلقة"];
      await dbManager.setSetting('caseStatuses', JSON.stringify(caseStatuses));
    } else {
      caseStatuses = JSON.parse(statuses);
    }

    // 3. حالات الجلسات
    let sStatuses = await dbManager.getSetting('sessionStatuses');
    if (!sStatuses) {
      sessionStatuses = ["قادمة", "منتهية"];
      await dbManager.setSetting('sessionStatuses', JSON.stringify(sessionStatuses));
    } else {
      sessionStatuses = JSON.parse(sStatuses);
    }
  } catch (error) {
    console.error("فشل تحميل التصنيفات والحالات:", error);
  }
}

function renderClassificationSettings() {
  const containerTypes = document.getElementById('settings-case-types-list');
  const containerCaseStatuses = document.getElementById('settings-case-statuses-list');
  const containerSessionStatuses = document.getElementById('settings-session-statuses-list');

  if (!containerTypes || !containerCaseStatuses || !containerSessionStatuses) return;

  const renderItem = (listName, val, idx) => `
    <div class="classification-item">
      <span>${val}</span>
      <button onclick="deleteClassificationItem('${listName}', ${idx})" style="background: none; border: none; color: var(--danger); font-weight: 700; cursor: pointer; font-size: 1rem; line-height: 1; padding: 2px 6px;">&times;</button>
    </div>
  `;

  containerTypes.innerHTML = caseTypes.map((t, idx) => renderItem('caseTypes', t, idx)).join('');
  containerCaseStatuses.innerHTML = caseStatuses.map((s, idx) => renderItem('caseStatuses', s, idx)).join('');
  containerSessionStatuses.innerHTML = sessionStatuses.map((s, idx) => renderItem('sessionStatuses', s, idx)).join('');
}

async function addClassificationItem(listName, inputId) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const val = input.value.trim();
  if (!val) return;

  let targetList;
  if (listName === 'caseTypes') targetList = caseTypes;
  else if (listName === 'caseStatuses') targetList = caseStatuses;
  else if (listName === 'sessionStatuses') targetList = sessionStatuses;

  if (targetList.includes(val)) {
    showToast("هذا التصنيف متواجد بالفعل.", "warning");
    return;
  }

  targetList.push(val);
  try {
    await dbManager.setSetting(listName, JSON.stringify(targetList));
    input.value = '';
    showToast("تمت إضافة التصنيف الجديد بنجاح.", "success");
    renderClassificationSettings();
    updateAllViews();
  } catch (error) {
    console.error(error);
    showToast("خطأ أثناء حفظ التصنيف.", "error");
  }
}

async function deleteClassificationItem(listName, idx) {
  let targetList;
  if (listName === 'caseTypes') targetList = caseTypes;
  else if (listName === 'caseStatuses') targetList = caseStatuses;
  else if (listName === 'sessionStatuses') targetList = sessionStatuses;

  if (targetList.length <= 1) {
    showToast("لا يمكن حذف آخر عنصر في التصنيف لضمان تكامل النظام.", "warning");
    return;
  }

  if (confirm("هل تريد حقاً إزالة هذا الخيار من النظام؟ لن تتأثر البيانات السابقة ولكن الخيار لن يظهر في النماذج بعد الآن.")) {
    targetList.splice(idx, 1);
    try {
      await dbManager.setSetting(listName, JSON.stringify(targetList));
      showToast("تم إزالة الخيار بنجاح.", "success");
      renderClassificationSettings();
      updateAllViews();
    } catch (error) {
      console.error(error);
      showToast("فشل حفظ التعديلات.", "error");
    }
  }
}

// ==========================================================================
// 16. إدارة ملفات وتوكيلات الموكلين (Client Documents & POAs Helpers)
// ==========================================================================

async function uploadClientFile(event) {
  const file = event.target.files[0];
  if (!file) return;

  if (!activeClientId) {
    showToast("خطأ: لم يتم تحديد الموكل النشط لتخزين الملف.", "error");
    return;
  }

  const attachmentItem = {
    clientId: Number(activeClientId),
    name: file.name,
    type: file.type,
    size: file.size,
    data: file, // تخزين كائن File/Blob مباشرة في قاعدة البيانات IndexedDB
    date: new Date().toISOString().split('T')[0]
  };

  try {
    await dbManager.add('attachments', attachmentItem);
    showToast("تم حفظ التوكيل/المستند بنجاح في ملف الموكل الشخصي.", "success");
    event.target.value = ''; // تفريغ الخانة
    await renderClientAttachments(activeClientId);
  } catch (error) {
    console.error("فشل حفظ ملف الموكل:", error);
    showToast("حدث خطأ أثناء حفظ الملف.", "error");
  }
}

let clientObjectUrls = [];

async function renderClientAttachments(clientId) {
  const grid = document.getElementById('profile-attachments-grid');
  if (!grid) return;

  // إخلاء الذاكرة المؤقتة من الروابط السابقة لمنع تسرب الذاكرة
  clientObjectUrls.forEach(url => URL.revokeObjectURL(url));
  clientObjectUrls = [];

  try {
    const allAttachments = await dbManager.getAll('attachments');
    const clientAttachments = allAttachments.filter(att => att.clientId === clientId);

    if (clientAttachments.length === 0) {
      grid.innerHTML = `<div style="grid-column: 1 / -1; font-size:0.85rem; color:var(--text-muted); text-align:center; padding:40px 10px;">لا توجد توكيلات أو ملفات مرفوعة لهذا الموكل حالياً.</div>`;
      return;
    }

    grid.innerHTML = clientAttachments.map(att => {
      const sizeFormatted = formatFileSize(att.size);
      const isImg = att.type.startsWith('image/');
      
      let previewHTML = '';
      let url = '';
      if (isImg) {
        url = URL.createObjectURL(att.data);
        clientObjectUrls.push(url);
        previewHTML = `<img src="${url}" style="max-width: 100%; max-height: 100%; object-fit: contain;">`;
      } else {
        // أيقونة مستند للملفات غير الصورية مثل PDF
        previewHTML = `
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 32px; height: 32px; color: var(--accent-gold);">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <polyline points="14 2 14 8 20 8"/>
          </svg>
          <div style="font-size:0.65rem;color:var(--text-muted);margin-top:4px;">${att.type.split('/')[1]?.toUpperCase() || 'ملف'}</div>
        `;
      }

      return `
        <div class="attachment-preview-card" style="background: rgba(255,255,255,0.02); border: 1px solid var(--border-color); border-radius: var(--border-radius-md); padding: 12px; display: flex; flex-direction: column; gap: 8px; position: relative;">
          <div class="img-wrapper" style="width: 100%; height: 120px; border-radius: var(--border-radius-sm); overflow: hidden; background: rgba(0,0,0,0.15); display: flex; flex-direction: column; align-items: center; justify-content: center; cursor: ${isImg ? 'pointer' : 'default'}; border: 1px dashed var(--border-color);" ${isImg ? `onclick="window.open('${url}', '_blank')" title="انقر لعرض الصورة بالحجم الكامل"` : ''}>
            ${previewHTML}
          </div>
          <div style="font-size: 0.75rem; font-weight: 700; text-overflow: ellipsis; overflow: hidden; white-space: nowrap; text-align: center; color: var(--text-main); margin-top: 4px;" title="${att.name}">${att.name}</div>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-top: auto; padding-top: 6px; border-top: 1px solid var(--border-color);">
            <span class="text-outfit" style="font-size: 0.65rem; color: var(--text-muted);">${sizeFormatted}</span>
            <div style="display: flex; gap: 4px;">
              <button class="btn btn-outline btn-sm" style="padding: 2px 6px; font-size: 0.65rem;" onclick="downloadAttachment(${att.id})">تحميل</button>
              <button class="btn btn-danger btn-sm" style="padding: 2px 6px; font-size: 0.65rem; background-color: var(--danger); border: none;" onclick="deleteClientAttachment(${att.id})">حذف</button>
            </div>
          </div>
        </div>
      `;
    }).join('');
  } catch (error) {
    console.error("خطأ أثناء جلب ورسم مرفقات العميل:", error);
    grid.innerHTML = `<div style="grid-column: 1 / -1; font-size:0.8rem; color:var(--danger); text-align:center; padding:20px;">فشل تحميل المعاينات والمستندات.</div>`;
  }
}

async function deleteClientAttachment(id) {
  if (confirm("هل أنت متأكد من رغبتك في حذف هذا المستند/التوكيل من ملف الموكل نهائياً؟")) {
    try {
      await dbManager.delete('attachments', id);
      showToast("تم حذف المستند/التوكيل بنجاح.", "success");
      if (activeClientId) {
        await renderClientAttachments(activeClientId);
      }
    } catch (error) {
      console.error("خطأ أثناء حذف ملف الموكل:", error);
      showToast("فشل حذف المستند.", "error");
    }
  }
}

// ==========================================================================
// 14. الميزات المتقدمة الجديدة (النسخ الاحتياطي، المخطط الدائري، واتساب، التقويم، المستندات الذكية)
// ==========================================================================

// أ. النسخ الاحتياطي التلقائي الصامت
async function triggerAutoBackup() {
  if (!window.location.protocol.startsWith('http')) return;
  try {
    const data = {
      clients: clients,
      cases: cases,
      sessions: sessions,
      financials: financials,
      tasks: tasks,
      settings: await dbManager.getAll('settings'),
      timestamp: new Date().toISOString()
    };
    await fetch('/backup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(data)
    });
  } catch (err) {
    console.error("خطأ في النسخ الاحتياطي التلقائي الصامت:", err);
  }
}

// ب. رسم مخطط توزيع القضايا حسب النوع (SVG Donut Chart)
function drawCaseTypesChart() {
  const container = document.getElementById('caseTypesChart');
  if (!container) return;
  
  const typeCounts = {};
  let total = 0;
  cases.forEach(c => {
    const type = c.type || 'غير حدد';
    typeCounts[type] = (typeCounts[type] || 0) + 1;
    total++;
  });
  
  if (total === 0) {
    container.innerHTML = `<div class="empty-state-row" style="padding:15px; font-size:0.8rem; color:var(--text-muted); width:100%; text-align:center;">لا توجد قضايا مضافة حالياً لتصنيفها.</div>`;
    return;
  }
  
  const colors = ['#f59e0b', '#10b981', '#3b82f6', '#ec4899', '#8b5cf6', '#06b6d4', '#f43f5e', '#a855f7'];
  let accumulatedPercent = 0;
  let paths = [];
  const keys = Object.keys(typeCounts);
  
  keys.forEach((type, idx) => {
    const count = typeCounts[type];
    const percent = count / total;
    const color = colors[idx % colors.length];
    
    const startAngle = accumulatedPercent * 360;
    const endAngle = (accumulatedPercent + percent) * 360;
    
    const rad = Math.PI / 180;
    const x1 = 50 + 38 * Math.cos(startAngle * rad);
    const y1 = 50 + 38 * Math.sin(startAngle * rad);
    const x2 = 50 + 38 * Math.cos(endAngle * rad);
    const y2 = 50 + 38 * Math.sin(endAngle * rad);
    
    const largeArcFlag = percent > 0.5 ? 1 : 0;
    
    const pathData = `
      M 50,50
      L ${x1},${y1}
      A 38,38 0 ${largeArcFlag} 1 ${x2},${y2}
      Z
    `;
    
    paths.push(`<path d="${pathData}" fill="${color}" stroke="var(--bg-card)" stroke-width="1" />`);
    accumulatedPercent += percent;
  });
  
  paths.push(`<circle cx="50" cy="50" r="20" fill="var(--bg-card)" />`);
  
  let legendHTML = `<div class="chart-legend-grid" style="max-height:160px; overflow-y:auto; padding-right:5px; width:100%;">`;
  keys.forEach((type, idx) => {
    const count = typeCounts[type];
    const percent = Math.round((count / total) * 100);
    const color = colors[idx % colors.length];
    legendHTML += `
      <div class="legend-item">
        <span class="legend-color-dot" style="background-color:${color};"></span>
        <span class="legend-label">${type} (${count})</span>
        <span class="legend-pct text-outfit">${percent}%</span>
      </div>
    `;
  });
  legendHTML += `</div>`;
  
  container.innerHTML = `
    <div class="donut-chart-wrapper" style="display:flex; flex-direction:column; align-items:center; gap:15px; width:100%;">
      <svg viewBox="0 0 100 100" style="width:100px; height:100px; transform: rotate(-90deg); flex-shrink:0;">
        ${paths.join('')}
      </svg>
      ${legendHTML}
    </div>
  `;
}

// ج. نظام رسائل الواتساب والتنبيهات
let currentWaClient = null;
let currentWaTemplateType = null;
let currentWaRecordId = null;

function openWhatsAppModal(clientId, type, recordId) {
  const client = clients.find(c => c.id === Number(clientId));
  if (!client) {
    showToast("خطأ: لم يتم تحديد موكل مرتبط بهذه العملية لتلقي الإشعار.", "error");
    return;
  }
  
  currentWaClient = client;
  currentWaTemplateType = type;
  currentWaRecordId = recordId;
  
  document.getElementById('wa-client-name').value = client.name;
  document.getElementById('wa-client-phone').value = client.phone || '';
  document.getElementById('wa-template-select').value = type;
  
  loadWhatsAppTemplate();
  openModal('whatsappModal');
}

function loadWhatsAppTemplate() {
  if (!currentWaClient) return;
  const type = document.getElementById('wa-template-select').value;
  const textarea = document.getElementById('wa-message-text');
  
  let text = '';
  const officeName = currentOfficeSettings.lawyerName;
  
  if (type === 'session') {
    let session = sessions.find(s => s.id === Number(currentWaRecordId));
    if (!session && currentWaRecordId === null) {
      const clientCases = cases.filter(c => c.clientId === currentWaClient.id);
      const caseIds = clientCases.map(c => c.id);
      const clientSessions = sessions.filter(s => caseIds.includes(s.caseId) && s.status === 'قادمة');
      if (clientSessions.length > 0) {
        session = clientSessions[0];
      }
    }
    
    if (session) {
      const associatedCase = cases.find(c => c.id === session.caseId);
      const caseTitle = associatedCase ? associatedCase.title : 'موضوع غير محدد';
      const court = associatedCase ? associatedCase.court : 'المحكمة المختصة';
      text = `السلام عليكم ورحمة الله وبركاته،\nالأستاذ المحترم ${currentWaClient.name}،\n\nنود تذكيركم بموعد جلسة محكمتكم القادمة المجدولة كالتالي:\n🔹 موضوع النزاع: ${caseTitle}\n🔹 جهة القضاء: ${court}\n🔹 تاريخ الجلسة: ${formatDateArabic(session.date)}\n🔹 الساعة: ${session.time}\n🔹 قاعة/دائرة: قاعة ${session.hall || '--'} / دائرة ${session.judge || '--'}\n🔹 متطلبات الجلسة: ${session.requirements || 'لا توجد متطلبات خاصة (أو حضور المحامي فقط)'}\n\nنأمل التنسيق معنا قبل الموعد بوقت كافٍ.\n\nمع خالص تحيات مكتب:\n⚖️ ${officeName}`;
    } else {
      text = `السلام عليكم ورحمة الله وبركاته،\nالأستاذ المحترم ${currentWaClient.name}،\n\nنود إعلامكم بجدولة جلسة قادمة في قضيتكم قريباً، يرجى التواصل معنا للاستعداد وسداد الرسوم إن وجدت.\n\nمع خالص تحيات مكتب:\n⚖️ ${officeName}`;
    }
  } else if (type === 'payment') {
    let finance = financials.find(f => f.id === Number(currentWaRecordId));
    if (finance) {
      const associatedCase = cases.find(c => c.id === finance.caseId);
      text = `السلام عليكم ورحمة الله وبركاته،\nالأستاذ المحترم ${currentWaClient.name}،\n\nنرفق لكم تفاصيل سند الاستلام المالي الإلكتروني:\n💵 رقم الإيصال: #${finance.id}\n💵 قيمة المبلغ: ${formatCurrency(finance.amount)} ج.م\n💵 طبيعة الحركة: ${finance.type === 'دخل' ? 'استلام دفعة أتعاب' : 'سداد رسوم ومصاريف قضائية'}\n💵 بتاريخ: ${formatDateArabic(finance.date)}\n💵 البيان: ${finance.description}\n💵 وسيلة الدفع: ${finance.method}\n\nنشكركم لثقتكم بمكتبنا.\n\nمع تحيات مكتب:\n⚖️ ${officeName}`;
    } else {
      text = `السلام عليكم ورحمة الله وبركاته،\nالأستاذ المحترم ${currentWaClient.name}،\n\nنرسل لكم إشعاراً مالياً مسجلاً بالحسابات يفيد بتسوية المعاملة المالية الخاصة بكم بالمكتب.\n\nمع تحيات مكتب:\n⚖️ ${officeName}`;
    }
  } else if (type === 'doc_request') {
    text = `السلام عليكم ورحمة الله وبركاته،\nالأستاذ المحترم ${currentWaClient.name}،\n\nنرجو من سيادتكم التكرم بإرسال أو إحضار الأوراق والمستندات التالية للمكتب في أقرب وقت لدراستها وتقديمها للجلسة القادمة:\n1- \n2- \n3- \n\nشاكرين ومقدرين حسن تعاونكم الكريم.\n\nمع تحيات مكتب:\n⚖️ ${officeName}`;
  } else {
    text = `السلام عليكم ورحمة الله وبركاته،\nالأستاذ المحترم ${currentWaClient.name}،\n\n`;
  }
  
  textarea.value = text;
}

function executeSendWhatsApp() {
  const phone = document.getElementById('wa-client-phone').value.trim();
  const text = document.getElementById('wa-message-text').value;
  
  if (!phone) {
    showToast("خطأ: يجب ملء رقم هاتف الموكل للإرسال.", "error");
    return;
  }
  
  let cleanedPhone = phone.replace(/[\s\-\+\(\)]/g, '');
  if (cleanedPhone.startsWith('00')) {
    cleanedPhone = cleanedPhone.substring(2);
  }
  
  if (cleanedPhone.startsWith('0') && cleanedPhone.length === 11) {
    cleanedPhone = '2' + cleanedPhone;
  }
  
  const url = `https://api.whatsapp.com/send?phone=${cleanedPhone}&text=${encodeURIComponent(text)}`;
  window.open(url, '_blank');
  closeModal('whatsappModal');
}

// د. أتمتة تعبئة المستندات الذكية
function populateDocGeneratorDropdowns() {
  const clientSelect = document.getElementById('docClientSelect');
  const caseSelect = document.getElementById('docCaseSelect');
  
  if (clientSelect) {
    clientSelect.innerHTML = '<option value="">-- اختر موكلاً --</option>' + 
      clients.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
  }
  
  if (caseSelect) {
    caseSelect.innerHTML = '<option value="">-- اختر قضية --</option>' + 
      cases.map(c => `<option value="${c.id}">${c.title} (رقم: ${c.number})</option>`).join('');
  }
}

function autoFillDocFromClient() {
  const clientId = document.getElementById('docClientSelect').value;
  if (!clientId) return;
  const client = clients.find(c => c.id === Number(clientId));
  if (!client) return;
  
  const templateType = document.getElementById('docTemplateSelect').value;
  
  if (templateType === 'contract') {
    const el = document.getElementById('df-client');
    if (el) { el.value = client.name; el.dispatchEvent(new Event('input')); }
  } else if (templateType === 'power_of_attorney') {
    const elClient = document.getElementById('df-client');
    const elNat = document.getElementById('df-nationalId');
    if (elClient) elClient.value = client.name;
    if (elNat) elNat.value = client.nationalId || '';
    if (elClient) elClient.dispatchEvent(new Event('input'));
  } else if (templateType === 'lawsuit_brief') {
    const elPlaintiff = document.getElementById('df-plaintiff');
    const elAddr = document.getElementById('df-plaintiffAddr');
    if (elPlaintiff) elPlaintiff.value = client.name;
    if (elAddr) elAddr.value = client.address || '';
    if (elPlaintiff) elPlaintiff.dispatchEvent(new Event('input'));
  }
}

function autoFillDocFromCase() {
  const caseId = document.getElementById('docCaseSelect').value;
  if (!caseId) return;
  const c = cases.find(cs => cs.id === Number(caseId));
  if (!c) return;
  
  if (c.clientId) {
    const clientSelect = document.getElementById('docClientSelect');
    if (clientSelect) {
      clientSelect.value = c.clientId;
      autoFillDocFromClient();
    }
  }
  
  const templateType = document.getElementById('docTemplateSelect').value;
  
  if (templateType === 'contract') {
    const elCase = document.getElementById('df-case');
    if (elCase) elCase.value = c.title;
    
    const caseFinances = financials.filter(f => f.caseId === c.id);
    const totalFees = caseFinances.filter(f => f.type === 'دخل').reduce((sum, f) => sum + Number(f.amount), 0);
    const elFees = document.getElementById('df-fees');
    const elAdvance = document.getElementById('df-advance');
    if (elFees) elFees.value = totalFees || '';
    if (elAdvance) elAdvance.value = (caseFinances.length > 0 ? caseFinances[0].amount : '') || '';
    
    if (elCase) elCase.dispatchEvent(new Event('input'));
  } else if (templateType === 'power_of_attorney') {
    const elCourt = document.getElementById('df-court');
    if (elCourt) { elCourt.value = c.court || ''; elCourt.dispatchEvent(new Event('input')); }
  } else if (templateType === 'lawsuit_brief') {
    const elCourt = document.getElementById('df-court');
    const elDef = document.getElementById('df-defendant');
    if (elCourt) elCourt.value = c.court || '';
    if (elDef) elDef.value = c.opponent || '';
    if (elCourt) elCourt.dispatchEvent(new Event('input'));
  }
}

// هـ. الأجندة والتقويم القضائي المزدوج (هجري/ميلادي)
let calendarCurrentDate = new Date();
let calendarSelectedDate = new Date();

function changeCalendarMonth(direction) {
  calendarCurrentDate.setMonth(calendarCurrentDate.getMonth() + direction);
  renderCalendar();
}

function getHijriDate(date) {
  try {
    const formatter = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric'
    });
    const hijriString = formatter.format(date);
    return hijriString.replace('هـ', '').trim();
  } catch (e) {
    return '--/--/----';
  }
}

function renderCalendar() {
  const monthYearHeader = document.getElementById('calendar-current-month-year');
  const daysBody = document.getElementById('calendar-days-body');
  if (!monthYearHeader || !daysBody) return;
  
  const year = calendarCurrentDate.getFullYear();
  const month = calendarCurrentDate.getMonth();
  
  const arabicMonths = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  monthYearHeader.innerText = `${arabicMonths[month]} ${year}`;
  
  const firstDayIndex = new Date(year, month, 1).getDay();
  let shift = firstDayIndex + 1;
  if (shift > 6) shift = 0;
  
  const totalDays = new Date(year, month + 1, 0).getDate();
  const prevMonthTotalDays = new Date(year, month, 0).getDate();
  
  let daysHTML = '';
  
  for (let i = shift; i > 0; i--) {
    const prevDay = prevMonthTotalDays - i + 1;
    daysHTML += `<div class="calendar-day-cell other-month"><span class="greg-num">${prevDay}</span></div>`;
  }
  
  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];
  const selectedStr = calendarSelectedDate.toISOString().split('T')[0];
  
  for (let day = 1; day <= totalDays; day++) {
    const currentLoopDate = new Date(year, month, day);
    const offset = currentLoopDate.getTimezoneOffset();
    const dUTC = new Date(currentLoopDate.getTime() - (offset*60*1000));
    const dateStr = dUTC.toISOString().split('T')[0];
    
    const isToday = dateStr === todayStr;
    const isSelected = dateStr === selectedStr;
    
    const hijriString = getHijriDate(currentLoopDate);
    const hijriDay = hijriString.split('/')[0];
    
    const daySessions = sessions.filter(s => s.date === dateStr);
    const dayTasks = tasks.filter(t => t.dueDate === dateStr && t.status !== 'done');
    
    let indicators = '';
    if (daySessions.length > 0) indicators += `<span class="indicator-dot session-dot" title="${daySessions.length} جلسة محاكمة"></span>`;
    if (dayTasks.length > 0) indicators += `<span class="indicator-dot task-dot" title="${dayTasks.length} مهام معلقة"></span>`;
    
    daysHTML += `
      <div class="calendar-day-cell ${isToday ? 'today-cell' : ''} ${isSelected ? 'active-day' : ''}" 
           data-date="${dateStr}" 
           onclick="selectCalendarDay(this, '${dateStr}')">
        <div class="cell-date-row">
          <span class="greg-num">${day}</span>
          <span class="hijri-num" title="التاريخ الهجري: ${hijriString}">${hijriDay}</span>
        </div>
        <div class="cell-indicators">
          ${indicators}
        </div>
      </div>
    `;
  }
  
  daysBody.innerHTML = daysHTML;
  renderCalendarSelectedEvents(selectedStr);
}

function selectCalendarDay(dayElem, dateStr) {
  const cells = document.querySelectorAll('.calendar-day-cell');
  cells.forEach(c => c.classList.remove('active-day'));
  dayElem.classList.add('active-day');
  
  calendarSelectedDate = new Date(dateStr);
  
  document.getElementById('calendar-selected-gregorian').innerText = formatDateArabic(dateStr);
  document.getElementById('calendar-selected-hijri').innerText = getHijriDate(calendarSelectedDate) + ' هـ';
  
  renderCalendarSelectedEvents(dateStr);
}

function renderCalendarSelectedEvents(dateStr) {
  const eventsContainer = document.getElementById('calendar-date-events');
  if (!eventsContainer) return;
  
  const daySessions = sessions.filter(s => s.date === dateStr);
  const dayTasks = tasks.filter(t => t.dueDate === dateStr);
  
  if (daySessions.length === 0 && dayTasks.length === 0) {
    eventsContainer.innerHTML = `<div class="empty-state-row" style="padding: 20px; font-size:0.82rem; text-align:center; width:100%;">لا توجد جلسات أو مهام مجدولة لهذا اليوم.</div>`;
    return;
  }
  
  let eventsHTML = '';
  
  daySessions.forEach(s => {
    const associatedCase = cases.find(c => c.id === s.caseId);
    const caseTitle = associatedCase ? associatedCase.title : 'قضية غير معروفة';
    eventsHTML += `
      <div class="event-card-item session" onclick="viewCaseTimeline(${s.caseId})" style="cursor:pointer;" title="انقر لفتح القضية">
        <div class="event-time-type">
          <span>🕒 الساعة: ${s.time}</span>
          <span class="badge" style="background-color:rgba(245,158,11,0.1); color:#f59e0b; padding:2px 6px; font-size:0.7rem;">جلسة محاكمة</span>
        </div>
        <div class="event-title-text">${caseTitle}</div>
        <div class="event-details-text">🏢 ${associatedCase ? associatedCase.court : '--'} | قاعة ${s.hall || '--'} | دائرة ${s.judge || '--'}</div>
        ${s.requirements ? `<div class="event-details-text" style="color:var(--accent-gold); font-size:0.72rem; margin-top:2px;">⚠️ الطلبات: ${s.requirements}</div>` : ''}
      </div>
    `;
  });
  
  dayTasks.forEach(t => {
    eventsHTML += `
      <div class="event-card-item task" onclick="navigateToView('tasks')" style="cursor:pointer;" title="انقر للذهاب للوحة المهام">
        <div class="event-time-type">
          <span>📅 مهمة مستحقة</span>
          <span class="badge" style="background-color:${t.status === 'done' ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)'}; color:${t.status === 'done' ? '#10b981' : '#ef4444'}; padding:2px 6px; font-size:0.7rem;">
            ${t.status === 'done' ? 'مكتملة' : 'معلقة'}
          </span>
        </div>
        <div class="event-title-text">${t.title}</div>
        <div class="event-details-text">الأهمية: <strong>${t.priority}</strong></div>
      </div>
    `;
  });
  
  eventsContainer.innerHTML = eventsHTML;
}

// أزرار الإضافة السريعة من الأجندة
function openAddSessionFromCalendar() {
  document.getElementById('sessionModalTitle').innerText = "إضافة جلسة محاكمة جديدة";
  document.getElementById('sessionForm').reset();
  document.getElementById('session-id').value = '';
  
  // ضبط التاريخ من التقويم النشط
  const offset = calendarSelectedDate.getTimezoneOffset();
  const dUTC = new Date(calendarSelectedDate.getTime() - (offset * 60 * 1000));
  const dateStr = dUTC.toISOString().split('T')[0];
  document.getElementById('session-date').value = dateStr;
  
  openModal('sessionModal');
}

function openAddTaskFromCalendar() {
  document.getElementById('taskForm').reset();
  document.getElementById('task-id').value = '';
  document.getElementById('task-status').value = 'todo';
  
  const offset = calendarSelectedDate.getTimezoneOffset();
  const dUTC = new Date(calendarSelectedDate.getTime() - (offset * 60 * 1000));
  const dateStr = dUTC.toISOString().split('T')[0];
  document.getElementById('task-dueDate').value = dateStr;
  
  openModal('taskModal');
}

function openAddCaseFromCalendar() {
  document.getElementById('caseModalTitle').innerText = "إضافة قضية جديدة";
  document.getElementById('caseForm').reset();
  document.getElementById('case-id').value = '';
  
  const offset = calendarSelectedDate.getTimezoneOffset();
  const dUTC = new Date(calendarSelectedDate.getTime() - (offset * 60 * 1000));
  const dateStr = dUTC.toISOString().split('T')[0];
  document.getElementById('case-startDate').value = dateStr;
  
  openModal('caseModal');
}

// ==========================================================================
// 17. المكتبة القانونية الرقمية (Legal Library)
// ==========================================================================

let libraryFiles      = [];       // كل ملفات المكتبة
let libCurrentCat     = 'all';    // التصنيف النشط
let libIsGridView     = true;     // طريقة العرض (شبكة / قائمة)
let libPendingFiles   = [];       // الملفات المنتظرة للرفع
let libCurrentFilePath = '';      // مسار الملف المفتوح حالياً

// --- تصنيفات بالعربية ---
const LIB_CAT_LABELS = {
  civil:'قانون مدني', criminal:'قانون جنائي', commercial:'قانون تجاري',
  labor:'قانون عمل', administrative:'قانون إداري',
  contracts:'صيغ العقود والدعاوي', other:'متنوع'
};

// --- أيقونات أنواع الملفات ---
function getFileIcon(fileName) {
  const ext = (fileName.split('.').pop() || '').toLowerCase();
  if (ext === 'pdf')                            return { icon: '📄', color: '#ef4444', label: 'PDF' };
  if (['doc','docx'].includes(ext))             return { icon: '📝', color: '#3b82f6', label: 'Word' };
  if (['xls','xlsx'].includes(ext))             return { icon: '📊', color: '#10b981', label: 'Excel' };
  if (['ppt','pptx'].includes(ext))             return { icon: '📋', color: '#f59e0b', label: 'PPT' };
  if (['png','jpg','jpeg','gif','svg','webp'].includes(ext)) return { icon: '🖼️', color: '#a855f7', label: 'صورة' };
  if (['txt','md'].includes(ext))               return { icon: '📃', color: '#6b7280', label: 'نص' };
  return { icon: '📁', color: '#c5a880', label: ext.toUpperCase() || 'ملف' };
}

// --- تنسيق حجم الملف ---
function formatFileSize(bytes) {
  if (!bytes) return '—';
  if (bytes < 1024)       return bytes + ' B';
  if (bytes < 1048576)    return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1048576).toFixed(1) + ' MB';
}

// ── تحميل ملفات المكتبة من الخادم ──────────────────────────────────────────
async function loadLibrary() {
  try {
    const res = await fetch('/library/list');
    if (res.ok) {
      libraryFiles = await res.json();
    } else {
      libraryFiles = [];
    }
  } catch {
    libraryFiles = [];
  }
  renderLibrary();
}

// ── عرض ملفات المكتبة ───────────────────────────────────────────────────────
function renderLibrary() {
  const container   = document.getElementById('libraryContainer');
  const searchTerm  = (document.getElementById('librarySearch')?.value || '').trim().toLowerCase();

  // تصفية الملفات
  const filtered = libraryFiles.filter(f => {
    const matchCat    = libCurrentCat === 'all' || f.category === libCurrentCat;
    const matchSearch = !searchTerm || f.name.toLowerCase().includes(searchTerm);
    return matchCat && matchSearch;
  });

  if (!container) return;

  // حالة فارغة
  if (filtered.length === 0) {
    container.innerHTML = `
      <div style="grid-column:1/-1;text-align:center;padding:60px 20px;color:var(--text-muted)">
        <div style="font-size:3rem;margin-bottom:12px">📚</div>
        <p style="font-size:1rem;font-weight:600">${libraryFiles.length === 0 ? 'المكتبة فارغة — ارفع ملفاتك القانونية الآن' : 'لا توجد ملفات مطابقة للبحث'}</p>
        ${libraryFiles.length === 0 ? '<button class="btn btn-primary" style="margin-top:16px" onclick="openUploadModal()">رفع أول ملف</button>' : ''}
      </div>`;
    return;
  }

  // شبكة البطاقات
  if (libIsGridView) {
    container.className = 'library-grid';
    container.innerHTML = filtered.map(f => buildLibraryCard(f)).join('');
  } else {
    // عرض قائمة
    container.className = 'library-list';
    container.innerHTML = `
      <table class="data-table" style="width:100%">
        <thead><tr>
          <th style="width:50px"></th>
          <th>اسم الملف</th>
          <th>التصنيف</th>
          <th>الحجم</th>
          <th>التاريخ</th>
          <th>الإجراءات</th>
        </tr></thead>
        <tbody>
          ${filtered.map(f => buildLibraryRow(f)).join('')}
        </tbody>
      </table>`;
  }
}

// بطاقة ملف (Grid)
function buildLibraryCard(f) {
  const { icon, color, label } = getFileIcon(f.name);
  const safePath = encodeURIComponent(f.path);
  const safeName = encodeURIComponent(f.name);
  const catLabel = LIB_CAT_LABELS[f.category] || f.category;
  const displayName = f.name.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  return `
    <div class="lib-file-card" onclick="openLibraryFile('${safePath}', '${safeName}')">
      <div class="lib-file-icon" style="background:${color}22;color:${color}">
        <span style="font-size:2.2rem">${icon}</span>
        <span class="lib-file-type-badge" style="background:${color}">${label}</span>
      </div>
      <div class="lib-file-info">
        <p class="lib-file-name" title="${displayName}">${displayName}</p>
        <p class="lib-file-meta">
          <span style="background:rgba(197,168,128,0.12);color:var(--accent-gold);padding:2px 8px;border-radius:10px;font-size:0.72rem">${catLabel}</span>
          <span style="color:var(--text-muted);font-size:0.75rem">${formatFileSize(f.size)}</span>
        </p>
      </div>
      <div class="lib-file-actions" onclick="event.stopPropagation()">
        <button class="btn btn-outline btn-sm" onclick="event.stopPropagation(); openLibraryExternal('${safePath}')" title="فتح بالتطبيق الافتراضي">↗</button>
        <button class="btn btn-danger btn-sm" onclick="event.stopPropagation(); deleteLibraryFile('${safePath}','${safeName}')" title="حذف">×</button>
      </div>
    </div>`;
}

// صف ملف (List)
function buildLibraryRow(f) {
  const { icon, color, label } = getFileIcon(f.name);
  const safePath = encodeURIComponent(f.path);
  const safeName = encodeURIComponent(f.name);
  const catLabel = LIB_CAT_LABELS[f.category] || f.category;
  const displayName = f.name.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  return `
    <tr>
      <td style="text-align:center;font-size:1.4rem">${icon}</td>
      <td style="font-weight:600;cursor:pointer;color:var(--accent-gold)" onclick="openLibraryFile('${safePath}','${safeName}')">${displayName}</td>
      <td><span style="background:rgba(197,168,128,0.12);color:var(--accent-gold);padding:2px 8px;border-radius:10px;font-size:0.75rem">${catLabel}</span></td>
      <td style="font-family:var(--font-english)">${formatFileSize(f.size)}</td>
      <td style="color:var(--text-muted);font-family:var(--font-english)">${f.modified || '—'}</td>
      <td>
        <div class="action-btns" onclick="event.stopPropagation()">
          <button class="btn btn-outline btn-sm" onclick="event.stopPropagation(); openLibraryExternal('${safePath}')">فتح</button>
          <button class="btn btn-danger btn-sm" onclick="event.stopPropagation(); deleteLibraryFile('${safePath}','${safeName}')">حذف</button>
        </div>
      </td>
    </tr>`;
}

// ── فتح ملف في العارض المدمج (PDF / صور) أو خارجياً ────────────────────────
function openLibraryFile(encodedPath, name) {
  const path = decodeURIComponent(encodedPath);
  const ext  = (path.split('.').pop() || '').toLowerCase();
  const url  = '/' + path;

  libCurrentFilePath = path;
  document.getElementById('fileViewerTitle').innerText = name;

  const frame = document.getElementById('fileViewerFrame');
  const img   = document.getElementById('fileViewerImage');

  if (['png','jpg','jpeg','gif','svg','webp'].includes(ext)) {
    // عرض صورة
    frame.style.display = 'none';
    img.style.display   = 'block';
    img.src             = url;
  } else if (ext === 'pdf') {
    // عرض PDF مدمج
    img.style.display   = 'none';
    frame.style.display = 'block';
    frame.src           = url;
  } else {
    // ملف آخر — فتح خارجي مباشرة
    openLibraryExternal(encodedPath);
    return;
  }
  openModal('modalFileViewer');
}

// فتح الملف بالتطبيق الافتراضي عبر الخادم
async function openLibraryExternal(encodedPath) {
  const path = decodeURIComponent(encodedPath);
  try {
    await fetch('/library/open?path=' + encodeURIComponent(path));
  } catch {
    showToast('تعذر فتح الملف. تأكد أن البرنامج يعمل بشكل طبيعي.', 'error');
  }
}

// زر "فتح في التطبيق الافتراضي" من داخل نافذة العرض
function openFileExternal() {
  if (libCurrentFilePath) {
    openLibraryExternal(encodeURIComponent(libCurrentFilePath));
  }
}

// ── حذف ملف ────────────────────────────────────────────────────────────────
async function deleteLibraryFile(encodedPath, encodedName) {
  const name = decodeURIComponent(encodedName);
  if (!confirm(`هل تريد حذف الملف "${name}" نهائياً من المكتبة؟`)) return;
  const path = decodeURIComponent(encodedPath);
  try {
    const res = await fetch('/library/delete?path=' + encodeURIComponent(path), { method: 'POST' });
    if (!res.ok && res.status !== 404) {
      showToast('فشل التواصل مع الخادم (كود: ' + res.status + ')', 'error');
      return;
    }
    const data = await res.json();
    if (data.success) {
      libraryFiles = libraryFiles.filter(f => f.path !== path);
      renderLibrary();
      showToast('تم حذف الملف من المكتبة بنجاح.', 'success');
    } else {
      showToast('فشل حذف الملف: ' + (data.error || 'خطأ غير معروف'), 'error');
    }
  } catch (err) {
    showToast('تعذر التواصل مع الخادم لحذف الملف.', 'error');
    console.error('Delete error:', err);
  }
}

// ── رفع ملفات ───────────────────────────────────────────────────────────────
function openUploadModal() {
  libPendingFiles = [];
  document.getElementById('libFilesList').innerHTML = '';
  document.getElementById('libSelectedFiles').style.display = 'none';
  document.getElementById('libUploadProgress').style.display = 'none';
  document.getElementById('libProgressBar').style.width = '0%';
  document.getElementById('libFileInput').value = '';
  document.getElementById('libUploadBtn').disabled = false;
  openModal('modalUploadFile');
}

function handleLibraryFileSelect(files) {
  libPendingFiles = Array.from(files);
  showPendingFilesList();
}

function handleLibraryDrop(event) {
  event.preventDefault();
  document.getElementById('libDropZone').classList.remove('dragover');
  libPendingFiles = Array.from(event.dataTransfer.files);
  showPendingFilesList();
}

function showPendingFilesList() {
  const listEl = document.getElementById('libFilesList');
  const wrapEl = document.getElementById('libSelectedFiles');
  if (!libPendingFiles.length) { wrapEl.style.display = 'none'; return; }
  wrapEl.style.display = 'block';
  listEl.innerHTML = libPendingFiles.map((f, i) => {
    const { icon, color } = getFileIcon(f.name);
    return `<div style="display:flex;align-items:center;gap:8px;padding:6px 10px;background:rgba(255,255,255,0.03);border-radius:6px;border:1px solid var(--border-color)">
      <span style="font-size:1.2rem">${icon}</span>
      <span style="font-size:0.85rem;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${f.name}</span>
      <span style="font-size:0.75rem;color:var(--text-muted)">${formatFileSize(f.size)}</span>
    </div>`;
  }).join('');
}

async function startLibraryUpload() {
  if (!libPendingFiles.length) {
    showToast('الرجاء اختيار ملف واحد على الأقل.', 'warning'); return;
  }
  const category = document.getElementById('libUploadCategory').value;
  const progressEl = document.getElementById('libUploadProgress');
  const barEl      = document.getElementById('libProgressBar');
  const statusEl   = document.getElementById('libUploadStatus');
  const btnEl      = document.getElementById('libUploadBtn');

  progressEl.style.display = 'block';
  btnEl.disabled = true;
  let uploaded = 0;
  let failed   = 0;

  for (const file of libPendingFiles) {
    statusEl.innerText = `جاري رفع: ${file.name} (${uploaded + failed + 1}/${libPendingFiles.length})`;
    try {
      // قراءة الملف كـ ArrayBuffer لضمان صحة الـ Content-Length
      const buffer = await file.arrayBuffer();
      const res = await fetch(
        `/library/upload?category=${encodeURIComponent(category)}&name=${encodeURIComponent(file.name)}`,
        {
          method: 'POST',
          body: buffer,
          headers: {
            'Content-Type': 'application/octet-stream',
            'Content-Length': buffer.byteLength.toString()
          }
        }
      );

      let data;
      try { data = await res.json(); } catch { data = {}; }

      if (res.ok && data.success) {
        uploaded++;
        barEl.style.width = Math.round(((uploaded + failed) / libPendingFiles.length) * 100) + '%';
      } else {
        failed++;
        showToast(`فشل رفع "${file.name}": ${data.error || 'كود ' + res.status}`, 'error');
      }
    } catch (err) {
      failed++;
      console.error('Upload error:', err);
      showToast(`خطأ في رفع "${file.name}": ${err.message}`, 'error');
    }
  }

  barEl.style.width = '100%';
  statusEl.innerText = `تم رفع ${uploaded} من ${libPendingFiles.length} ملف بنجاح${failed > 0 ? ` (فشل ${failed})` : ' ✓'}`;

  setTimeout(async () => {
    closeModal('modalUploadFile');
    // إعادة تحميل القائمة من الخادم للتأكد من التزامن
    await loadLibrary();
    if (uploaded > 0) showToast(`تم رفع ${uploaded} ملف للمكتبة بنجاح.`, 'success');
  }, 800);
}

// ── تصفية المكتبة ──────────────────────────────────────────────────────────
function setLibraryCategory(btn, cat) {
  libCurrentCat = cat;
  document.querySelectorAll('.lib-cat-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderLibrary();
}

function filterLibrary() { renderLibrary(); }

// ── تبديل طريقة العرض ─────────────────────────────────────────────────────
function toggleLibraryView() {
  libIsGridView = !libIsGridView;
  const btn = document.getElementById('libViewToggleBtn');
  if (btn) {
    btn.innerHTML = libIsGridView
      ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>`
      : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>`;
  }
  renderLibrary();
}
