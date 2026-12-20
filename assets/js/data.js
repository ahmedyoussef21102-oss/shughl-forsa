/* =========================================================
   شُغل — البيانات (v3)
   الجزء اللي فوق: قوايم المجالات والدول والميزانية (ثابتة).
   الجزء اللي تحت: DEMO_JOBS و DEMO_JOB_DETAILS، ودي البيانات
   الاحتياطية اللي بتظهر لو قاعدة البيانات مش متصلة (أوفلاين).
   لما الاتصال بـ Supabase ينجح، db.js بيبدّل JOBS و JOB_DETAILS
   ببيانات الداتابيز، والكود الباقي بيشتغل زي ما هو.
   ========================================================= */

const CATEGORIES = [
  { key: 'all',         label: 'كل المجالات' },
  { key: 'devops',      label: 'DevOps' },
  { key: 'network',     label: 'شبكات' },
  { key: 'docker',      label: 'دوكر وحاويات' },
  { key: 'linux',       label: 'لينكس وسيرفرات' },
  { key: 'web',         label: 'تطوير ويب' },
  { key: 'design',      label: 'تصميم' },
  { key: 'translation', label: 'ترجمة' },
  { key: 'word',        label: 'وورد ومستندات' },
  { key: 'data',        label: 'إدخال بيانات' },
];

const COUNTRIES = [
  { key: 'all',    label: 'كل الدول' },
  { key: 'SA',     label: 'السعودية' },
  { key: 'AE',     label: 'الإمارات' },
  { key: 'EG',     label: 'مصر' },
];

/* فلاتر الميزانية بالمقابل بالجنيه المصري (تقريبي، للمقارنة بس) */
const BUDGET_BANDS = [
  { key: 'all',  label: 'أي ميزانية' },
  { key: 'b1',   label: 'أقل من 5,000 ج.م',   min: 0,     max: 5000 },
  { key: 'b2',   label: '5,000 – 15,000 ج.م', min: 5000,  max: 15000 },
  { key: 'b3',   label: '15,000 – 40,000 ج.م', min: 15000, max: 40000 },
  { key: 'b4',   label: 'أكثر من 40,000 ج.م', min: 40000, max: Infinity },
];

/* أسعار تحويل تقريبية ثابتة (تُحدَّث لاحقًا من API أسعار) */
const FX_TO_EGP = { EGP: 1, SAR: 13.3, AED: 13.6, USD: 50 };

const CURRENCY_LABEL = { EGP: 'ج.م', SAR: 'ر.س', AED: 'د.إ', USD: '$' };

const COUNTRY_LABEL = { SA: 'السعودية', AE: 'الإمارات', EG: 'مصر', ANY: 'أي مكان' };

const DEMO_JOBS = [
  {
    id: 'j01', category: 'devops',
    title: 'إعداد CI/CD لمشروع Laravel على GitLab',
    desc: 'محتاج pipeline يبني ويختبر وينشر تلقائيًا على سيرفر Ubuntu، مع إشعارات على Slack عند كل deploy.',
    tags: ['GitLab CI', 'Laravel', 'Ubuntu'],
    budget: { min: 2500, max: 4000, currency: 'SAR' },
    country: 'SA', remote: true,
    source: 'مستقل', url: 'https://mostaql.com/project/1045821',
    postedHours: 2,
  },
  {
    id: 'j02', category: 'network',
    title: 'حل Packet Tracer لشبكة جامعة (VLAN + OSPF)',
    desc: 'مشروع تخرج بسيط: 3 مبانٍ، VLANs، OSPF بين الراوترات، وتقرير PDF بالخطوات والـ screenshots.',
    tags: ['Packet Tracer', 'OSPF', 'VLAN'],
    budget: { min: 400, max: 700, currency: 'SAR' },
    country: 'SA', remote: true,
    source: 'خمسات', url: 'https://khamsat.com/community/requests/992140',
    postedHours: 4,
  },
  {
    id: 'j03', category: 'docker',
    title: 'Dockerize تطبيق Node.js مع Nginx وSSL',
    desc: 'عندي تطبيق Express شغال على VPS، عايز Docker Compose مع Nginx وcertbot وتوثيق طريقة النشر.',
    tags: ['Docker', 'Nginx', "Let's Encrypt"],
    budget: { min: 1200, max: 1800, currency: 'EGP' },
    country: 'EG', remote: true,
    source: 'مستقل', url: 'https://mostaql.com/project/1046114',
    postedHours: 5,
  },
  {
    id: 'j04', category: 'linux',
    title: 'ضبط سيرفر Ubuntu وتأمينه (SSH, UFW, Fail2ban)',
    desc: 'سيرفر جديد من DigitalOcean، مطلوب تأمينه وإعداد مستخدمين ونسخ احتياطي أسبوعي + شرح مختصر.',
    tags: ['Ubuntu', 'UFW', 'Fail2ban'],
    budget: { min: 800, max: 1200, currency: 'SAR' },
    country: 'SA', remote: true,
    source: 'خمسات', url: 'https://khamsat.com/community/requests/992387',
    postedHours: 7,
  },
  {
    id: 'j05', category: 'web',
    title: 'واجهة متجر إلكتروني بـ React',
    desc: '3 صفحات: الرئيسية، صفحة المنتج، والسلة. متجاوبة مع الموبايل وبدعم كامل للعربي RTL.',
    tags: ['React', 'Tailwind', 'RTL'],
    budget: { min: 3000, max: 5000, currency: 'SAR' },
    country: 'AE', remote: true,
    source: 'مستقل', url: 'https://mostaql.com/project/1045902',
    postedHours: 9,
  },
  {
    id: 'j06', category: 'design',
    title: 'تصميم 10 بوستات سوشيال ميديا لمطعم',
    desc: 'محتاج 10 تصاميم إنستجرام بهوية المطعم (لوجو وألوان موجودة)، مع نسخ للتعديل.',
    tags: ['Photoshop', 'Instagram', 'Branding'],
    budget: { min: 500, max: 800, currency: 'EGP' },
    country: 'EG', remote: true,
    source: 'خمسات', url: 'https://khamsat.com/community/requests/992455',
    postedHours: 11,
  },
  {
    id: 'j07', category: 'translation',
    title: 'ترجمة 20 صفحة تقنية من الإنجليزية للعربية',
    desc: 'دليل استخدام برنامج محاسبة، 20 صفحة PDF. مطلوب ترجمة دقيقة للمصطلحات المحاسبية.',
    tags: ['ترجمة', 'IT', 'PDF'],
    budget: { min: 600, max: 900, currency: 'EGP' },
    country: 'EG', remote: true,
    source: 'مستقل', url: 'https://mostaql.com/project/1045773',
    postedHours: 13,
  },
  {
    id: 'j08', category: 'word',
    title: 'تفريغ وثيقة Word لمشروع تخرج (60 صفحة)',
    desc: 'تفريغ نصي من PDF إلى Word بتنسيق العناوين والجداول، مع فهرس تلقائي وترقيم صفحات.',
    tags: ['Word', 'PDF', 'تنسيق'],
    budget: { min: 250, max: 400, currency: 'EGP' },
    country: 'EG', remote: true,
    source: 'خمسات', url: 'https://khamsat.com/community/requests/992501',
    postedHours: 15,
  },
  {
    id: 'j09', category: 'data',
    title: 'إدخال بيانات 500 فاتورة في Excel',
    desc: '500 فاتورة ممسوحة PDF، المطلوب إدخال رقم الفاتورة والتاريخ والمبلغ واسم العميل في شيت واحد.',
    tags: ['Excel', 'Data Entry'],
    budget: { min: 400, max: 600, currency: 'EGP' },
    country: 'EG', remote: true,
    source: 'خمسات', url: 'https://khamsat.com/community/requests/992530',
    postedHours: 17,
  },
  {
    id: 'j10', category: 'devops',
    title: 'مراقبة سيرفرات بـ Prometheus و Grafana',
    desc: '3 سيرفرات، مطلوب إعداد node_exporter ولوحات جاهزة وتنبيهات على تليجرام لو الـ CPU أو الديسك عدّى الحد.',
    tags: ['Prometheus', 'Grafana', 'Monitoring'],
    budget: { min: 3500, max: 6000, currency: 'SAR' },
    country: 'SA', remote: true,
    source: 'مستقل', url: 'https://mostaql.com/project/1046220',
    postedHours: 19,
  },
  {
    id: 'j11', category: 'network',
    title: 'إعداد VPN بين فرعين (Site-to-Site)',
    desc: 'راوتر Cisco RV340 في كل فرع، عايز الاتصال يشتغل بشكل ثابت مع IP ثابت وخطة عناوين واضحة.',
    tags: ['VPN', 'Cisco', 'Routing'],
    budget: { min: 1500, max: 2500, currency: 'AED' },
    country: 'AE', remote: false,
    source: 'مستقل', url: 'https://mostaql.com/project/1046021',
    postedHours: 21,
  },
  {
    id: 'j12', category: 'linux',
    title: 'سكربت Bash لنسخ احتياطي يومي',
    desc: 'سكربت ياخد نسخة من مجلد المشروع وقاعدة MySQL، يضغطها ويرفعها على S3، ويحذف الأقدم من 7 أيام.',
    tags: ['Bash', 'Cron', 'rsync'],
    budget: { min: 300, max: 500, currency: 'EGP' },
    country: 'EG', remote: true,
    source: 'خمسات', url: 'https://khamsat.com/community/requests/992588',
    postedHours: 23,
  },
  {
    id: 'j13', category: 'web',
    title: 'إصلاح مشكلة RTL في قالب Bootstrap',
    desc: 'القالب إنجليزي وعايزه يبقى عربي من اليمين للشمال من غير ما يتكسر التصميم على الموبايل.',
    tags: ['Bootstrap', 'RTL', 'CSS'],
    budget: { min: 200, max: 350, currency: 'SAR' },
    country: 'SA', remote: true,
    source: 'خمسات', url: 'https://khamsat.com/community/requests/992612',
    postedHours: 26,
  },
  {
    id: 'j14', category: 'docker',
    title: 'ترحيل مشروع من VPS لـ Docker Swarm',
    desc: 'عندي 4 خدمات (API، Worker، Redis، Postgres) شغالة يدوي، عايزهم على Swarm مع CI/CD بسيط.',
    tags: ['Docker Swarm', 'CI/CD', 'Postgres'],
    budget: { min: 4000, max: 7000, currency: 'SAR' },
    country: 'SA', remote: true,
    source: 'مستقل', url: 'https://mostaql.com/project/1046338',
    postedHours: 28,
  },
  {
    id: 'j15', category: 'design',
    title: 'هوية بصرية كاملة لشركة صغيرة',
    desc: 'لوجو + دليل ألوان وخطوط + كارت شخصي + ترويسة خطابات. الشركة في مجال المقاولات.',
    tags: ['Logo', 'Branding', 'Illustrator'],
    budget: { min: 2000, max: 3500, currency: 'AED' },
    country: 'AE', remote: true,
    source: 'مستقل', url: 'https://mostaql.com/project/1046095',
    postedHours: 30,
  },
  {
    id: 'j16', category: 'translation',
    title: 'ترجمة عقد عمل من العربية للإنجليزية',
    desc: 'عقد 6 صفحات، مطلوب ترجمة قانونية دقيقة مع الحفاظ على التنسيق في Word.',
    tags: ['Legal', 'Translation', 'Word'],
    budget: { min: 400, max: 700, currency: 'SAR' },
    country: 'SA', remote: true,
    source: 'خمسات', url: 'https://khamsat.com/community/requests/992640',
    postedHours: 32,
  },
  {
    id: 'j17', category: 'word',
    title: 'تنسيق رسالة ماجستير على قالب الجامعة',
    desc: 'الرسالة جاهزة نصيًا، المطلوب تطبيق قالب الجامعة: هوامش، عناوين، فهرس، جداول وأشكال مرقمة.',
    tags: ['Word', 'Thesis', 'Formatting'],
    budget: { min: 500, max: 900, currency: 'SAR' },
    country: 'SA', remote: true,
    source: 'مستقل', url: 'https://mostaql.com/project/1046180',
    postedHours: 35,
  },
  {
    id: 'j18', category: 'data',
    title: 'تنظيف وترتيب قاعدة بيانات عملاء (3000 صف)',
    desc: 'شيت فيه أرقام مكررة وأسماء مكتوبة بصيغ مختلفة، عايز توحيد الصيغ وإزالة التكرار وتقرير بسيط.',
    tags: ['Excel', 'Data Cleaning'],
    budget: { min: 700, max: 1000, currency: 'EGP' },
    country: 'EG', remote: true,
    source: 'مستقل', url: 'https://mostaql.com/project/1046255',
    postedHours: 38,
  },
  {
    id: 'j19', category: 'devops',
    title: 'نشر تطبيق Django على AWS EC2 مع RDS',
    desc: 'تطبيق جاهز، عايزه شغال على EC2 خلف Nginx مع RDS ونسخ احتياطي يومي، وتوثيق خطوات النشر.',
    tags: ['AWS', 'Django', 'EC2'],
    budget: { min: 3000, max: 4500, currency: 'EGP' },
    country: 'EG', remote: true,
    source: 'مستقل', url: 'https://mostaql.com/project/1046377',
    postedHours: 41,
  },
  {
    id: 'j20', category: 'network',
    title: 'شرح عملي لـ Wireshark + تقرير تحليل حزمة',
    desc: 'مطلوب تحليل capture جاهز (HTTP وDNS) وشرح الخطوات في تقرير 5 صفحات مع screenshots.',
    tags: ['Wireshark', 'تحليل', 'تقرير'],
    budget: { min: 250, max: 400, currency: 'SAR' },
    country: 'SA', remote: true,
    source: 'خمسات', url: 'https://khamsat.com/community/requests/992701',
    postedHours: 44,
  },
  {
    id: 'j21', category: 'web',
    title: 'بوت واتساب لإرسال الفواتير للعملاء',
    desc: 'محتاج بوت يقرأ من Google Sheets ويبعت فاتورة PDF لكل عميل في موعده، مع لوج للإرسال.',
    tags: ['Node.js', 'WhatsApp API', 'Automation'],
    budget: { min: 2500, max: 4000, currency: 'EGP' },
    country: 'EG', remote: true,
    source: 'مستقل', url: 'https://mostaql.com/project/1046420',
    postedHours: 47,
  },
  {
    id: 'j22', category: 'design',
    title: 'تصميم واجهة تطبيق موبايل (Figma) 6 شاشات',
    desc: 'تطبيق توصيل طلبات، مطلوب 6 شاشات + مكونات قابلة لإعادة الاستخدام ونموذج تفاعلي بسيط.',
    tags: ['Figma', 'UI/UX', 'Mobile'],
    budget: { min: 1500, max: 2500, currency: 'SAR' },
    country: 'SA', remote: true,
    source: 'مستقل', url: 'https://mostaql.com/project/1046301',
    postedHours: 50,
  },
  {
    id: 'j23', category: 'translation',
    title: 'ترجمة فيديو تدريبي 15 دقيقة (Subtitles)',
    desc: 'فيديو إنجليزي، مطلوب ملف ترجمة عربي متزامن (SRT) وخالي من الأخطاء الإملائية.',
    tags: ['Subtitles', 'Translation', 'SRT'],
    budget: { min: 300, max: 500, currency: 'AED' },
    country: 'AE', remote: true,
    source: 'خمسات', url: 'https://khamsat.com/community/requests/992744',
    postedHours: 53,
  },
  {
    id: 'j24', category: 'word',
    title: 'كتابة 20 مقال قصير عن التقنية',
    desc: '20 مقال، 500 كلمة للمقال، عن مواضيع تقنية عامة. مطلوب أسلوب بسيط وخالي من الحشو.',
    tags: ['Content', 'SEO', 'Arabic'],
    budget: { min: 800, max: 1200, currency: 'EGP' },
    country: 'EG', remote: true,
    source: 'مستقل', url: 'https://mostaql.com/project/1046455',
    postedHours: 56,
  },
  {
    id: 'j25', category: 'data',
    title: 'إدخال 1000 اسم في Google Sheets',
    desc: 'قائمة أسماء من صور واتساب، المطلوب إدخالها في شيت مع رقم الموبايل والمدينة.',
    tags: ['Sheets', 'Data Entry'],
    budget: { min: 200, max: 350, currency: 'EGP' },
    country: 'EG', remote: true,
    source: 'تليجرام', url: 'https://t.me/freelance_sa_jobs/1842',
    postedHours: 59,
  },
  {
    id: 'j26', category: 'devops',
    title: 'تحويل نشر يدوي لـ GitHub Actions',
    desc: 'فريق صغير بينشر يدوي بـ SSH، عايزين workflow يبني ويختبر وينشر على السيرفر عند كل push على main.',
    tags: ['GitHub Actions', 'CI/CD', 'Node'],
    budget: { min: 1500, max: 2200, currency: 'AED' },
    country: 'AE', remote: true,
    source: 'مستقل', url: 'https://mostaql.com/project/1046502',
    postedHours: 62,
  },
  {
    id: 'j27', category: 'linux',
    title: 'تركيب وتأمين Nextcloud على سيرفر',
    desc: 'سيرفر Ubuntu 22.04 فاضي، مطلوب Nextcloud مع SSL ودومين ونسخ احتياطي، وتسليم بيانات الدخول.',
    tags: ['Nextcloud', 'Ubuntu', 'SSL'],
    budget: { min: 1200, max: 1800, currency: 'SAR' },
    country: 'SA', remote: true,
    source: 'خمسات', url: 'https://khamsat.com/community/requests/992788',
    postedHours: 66,
  },
  {
    id: 'j28', category: 'network',
    title: 'مشروع تخرج شبكات: تصميم + تقرير 30 صفحة',
    desc: 'تصميم شبكة لشركة متوسطة (3 طوابق) في Packet Tracer، مع تقرير 30 صفحة وعرض تقديمي.',
    tags: ['Packet Tracer', 'تقرير', 'تصميم'],
    budget: { min: 900, max: 1400, currency: 'SAR' },
    country: 'SA', remote: true,
    source: 'تليجرام', url: 'https://t.me/freelance_sa_jobs/1877',
    postedHours: 70,
  },
];

/* =========================================================
   وصف أطول لكل طلب — بيظهر في صفحة تفاصيل الطلب.
   بيانات تجريبية زي باقي الطلبات، مكتوبة للعرض بس.
   ========================================================= */

/* الطلبات اللي فوق دي بيانات عرض (بتظهر بس لو الداتابيز مش متصلة)،
   فبنعلّم عليها isDemo عشان تطلع عليها شارة «مثال تجريبي». */
DEMO_JOBS.forEach((job) => {
  job.isDemo = true;
});

const DEMO_JOB_DETAILS = {
  j01: "المشروع Laravel 10 على GitLab، وفيه بيئة staging واحدة. المطلوب pipeline من 3 مراحل (build، test، deploy) مع cache للمكاتب، والـ deploy يكون بـ SSH key مش باسورد. التسليم: ملف .gitlab-ci.yml شغال + شرح مكتوب للخطوات.",
  j02: "المطلوب 3 مبانٍ (إدارة، معامل، مكتبة) وكل مبنى على VLAN لوحده، مع OSPF بين الراوترات و DHCP لكل VLAN. التسليم ملف .pkt + تقرير PDF فيه جدول العناوين وخطوات الإعداد مع screenshots من Packet Tracer.",
  j03: "التطبيق Express متصل بـ Postgres على نفس السيرفر. عايز Dockerfile وdocker-compose.yml وNginx كـ reverse proxy وشهادة SSL بـ certbot مع تجديد تلقائي. التسليم: الملفات + README بخطوات النشر على سيرفر فاضي.",
  j04: "السيرفر Ubuntu 22.04 جديد ومفتوح على النت من غير أي تأمين. المطلوب: مستخدم غير root بـ sudo، تعطيل دخول root، مفاتيح SSH، UFW، Fail2ban، تحديثات أمنية تلقائية، وسكربت نسخ احتياطي أسبوعي. التسليم تقرير مختصر بالإعدادات اللي اتعملت.",
  j05: "التصميم موجود في Figma، والمطلوب تنفيذه بـ React + Tailwind. الصفحات: الرئيسية بقائمة المنتجات، صفحة المنتج بالتفاصيل والصور، والسلة بإجمالي وكميات. مهم جدًا اتجاه RTL كامل والخط عربي، والكود يبقى مكوّنات قابلة لإعادة الاستخدام.",
  j06: "الهوية موجودة (لوجو وألوان وخط)، والمطلوب 10 تصاميم مربعة بمقاس إنستجرام: 4 عروض، 3 أطباق، 2 مناسبات، 1 إعلان افتتاح. التسليم ملفات PSD مفتوحة + نسخ PNG جاهزة للنشر.",
  j07: "الدليل 20 صفحة عن برنامج محاسبة، فيه جداول وشاشات مشروحة. مطلوب ترجمة للمصطلحات المحاسبية بشكل ثابت في كل الصفحات (مصطلح واحد لكل مفهوم). التسليم ملف Word بالعربي بنفس التنسيق والأشكال.",
  j08: "المشروع 60 صفحة PDF ممسوح نصيًا، المطلوب تفريغه في Word بنفس ترتيب العناوين والفقرات. لازم فهرس تلقائي، ترقيم صفحات، والجداول تتحول لجداول Word حقيقية مش صور. التسليم ملف docx نهائي.",
  j09: "الفاتورة فيها: رقم الفاتورة، التاريخ، اسم العميل، المبلغ، والضريبة. المطلوب شيت واحد بترتيب ثابت، وأي فاتورة مش واضحة تتحط في ورقة تانية اسمها «محتاج مراجعة». التسليم ملف Excel.",
  j10: "التلاتة سيرفرات Ubuntu واحد منهم عليه قاعدة البيانات. المطلوب Prometheus + node_exporter + لوحة Grafana جاهزة (CPU، RAM، ديسك، شبكة) وتنبيهات تليجرام لما أي حد يعدّي 85%. التسليم: ملفات الإعداد + جولة شرح نصية.",
  j11: "الفرعين على شبكتين مختلفتين، وكل فرع فيه راوتر RV340 ومخرج إنترنت بـ IP ثابت. المطلوب Site-to-Site VPN شغال ثابت، مع خطة عناوين متكتبة عشان مايحصلش تعارض. التسليم: إعدادات الراوترين + اختبار اتصال موثق.",
  j12: "المطلوب سكربت Bash يشتغل من cron كل يوم بالليل: ياخد نسخة من مجلد المشروع و mysqldump لقاعدة البيانات، يضغطهم في ملف واحد بتاريخ اليوم، يرفعهم على S3 بـ aws cli، ويحذف النسخ الأقدم من 7 أيام. التسليم السكربت + طريقة التركيب.",
  j13: "القالب Bootstrap 5 إنجليزي، والمشكلة إن لما بنحط dir=\"rtl\" القائمة والجداول والنماذج بتتكسر. المطلوب تعديل CSS يخلي الموقع عربي سليم على الديسكتوب والموبايل من غير ما يتغير شكل التصميم الأصلي. التسليم: ملفات CSS المعدلة + ملاحظات بالتغييرات.",
  j14: "الخدمات شغالة على سيرفر واحد بـ docker run وcompose غير منظم. المطلوب ترحيل لـ Docker Swarm على 3 عقد، مع شبكة داخلية و secrets للباسوردات و healthcheck لكل خدمة. التسليم: ملفات الـ stack + خطوات الترحيل بدون توقف طويل.",
  j15: "الشركة مقاولات صغيرة، وعايزين هوية بسيطة وواضحة مش معقدة. المطلوب: 3 مقترحات لوجو وواحد نهائي، دليل ألوان وخطوط (صفحة واحدة)، كارت شخصي، وترويسة خطابات. التسليم ملفات المصدر + PDF للهوية.",
  j16: "العقد 6 صفحات عربي، فيه بنود جزاءات وسرية ومدة. المطلوب ترجمة إنجليزية قانونية دقيقة بنفس ترقيم البنود والتنسيق في Word. التسليم docx فيه العربي والإنجليزي جنب بعض للمراجعة.",
  j17: "الرسالة مكتوبة وجاهزة، الناقص تطبيق قالب الجامعة: هوامش محددة، عناوين بمستويات، فهرس آلي، ترقيم صفحات يبدأ من المقدمة، وجداول وأشكال بأرقام وتعليقات. التسليم ملف Word مطابق للقالب + نسخة PDF.",
  j18: "الشيت فيه حوالي 3000 صف، أرقام موبايل بصيغ مختلفة (بمسافات و+20 وأحيانًا 002) وأسماء مكررة بحروف مختلفة. المطلوب توحيد الصيغة، إزالة التكرار، وتقرير قصير بعدد الصفوف اللي اتشالت. التسليم ملف Excel نظيف.",
  j19: "التطبيق Django جاهز ومتجرّب محليًا، محتاج نشره على EC2 مع RDS لـ Postgres. المطلوب: Gunicorn + Nginx، متغيرات البيئة في ملف منفصل، SSL، ونسخ احتياطي يومي للداتابيز. التسليم: خطوات النشر مكتوبة خطوة خطوة + التطبيق شغال.",
  j20: "فيه ملف capture جاهز فيه HTTP وDNS، والمطلوب تحليل: إيه اللي حصل في كل جلسة، الأخطاء، والـ DNS queries. التسليم تقرير 5 صفحات فيه screenshots من Wireshark وتشرح الفلاتر المستخدمة. مفيد جدًا لو انت بتدرّس شبكات.",
  j21: "العملاء وأرقامهم ومبالغ الفواتير موجودة في Google Sheets. المطلوب بوت يقرأ الشيت كل يوم، يبعت PDF للعميل على واتساب، ويسجّل حالة الإرسال في عمود جديد. التسليم كود + طريقة التشغيل على سيرفر صغير.",
  j22: "التطبيق توصيل طلبات، والـ flow الأساسي: تسجيل، تصفح مطاعم، صفحة مطعم، سلة، متابعة الطلب، والبروفايل. المطلوب 6 شاشات في Figma بمكونات (buttons، inputs، cards) ونموذج تفاعلي بسيط للعرض. التسليم رابط Figma + صور PNG.",
  j23: "الفيديو تدريبي 15 دقيقة إنجليزي، فيه مصطلحات تقنية لازم تترجم صح. المطلوب ملف SRT عربي متزامن مع الكلام (مش ترجمة حرفية)، وخالي من الأخطاء الإملائية. التسليم ملف SRT + نسخة مدمجة للمراجعة.",
  j24: "المواضيع تقنية عامة (أمن معلومات، سحابة، إنتاجية) والجمهور مبتدئ. كل مقال 500 كلمة، عنوان واضح، مقدمة وخاتمة، ومن غير حشو. التسليم 20 ملف Word أو مستند واحد منظم بالعناوين.",
  j25: "الصور من شات واتساب، حوالي 1000 اسم مكتوب بخط اليد. المطلوب شيت فيه: الاسم، رقم الموبايل، المدينة، وأي ملاحظة مش واضحة. التسليم Google Sheets بصلاحية تعليق، والدفع على مرحلتين.",
  j26: "الكود على GitHub، والنشر حاليًا SSH يدوي على سيرفر واحد. المطلوب workflow على GitHub Actions: install، lint، test، build، وبعدين deploy على main بس. التسليم ملف workflow + Secrets متظبطة + تجربة نشر ناجحة.",
  j27: "السيرفر Ubuntu 22.04 فاضي ودومين جاهز مش مربوط. المطلوب Nextcloud بآخر إصدار، SSL بـ Let's Encrypt، نسخ احتياطي يومي للداتا والداتابيز، وإعدادات أمان أساسية. التسليم بيانات الدخول + ملاحظة بالنسخ الاحتياطي.",
  j28: "الشركة 3 طوابق، حوالي 60 موظف، ومحتاجة شبكة فيها VLANs للطوابق والقسم الإداري وسيرفر داخلي. المطلوب تصميم في Packet Tracer شغال + تقرير 30 صفحة (مقدمة، تحليل المتطلبات، التصميم، الاختبار) + عرض تقديمي 10 سلايدات.",
};

/* ---------------------------------------------------------
   الحالة الحالية للبيانات: بتبدأ بالبيانات التجريبية،
   وdb.js بيبدّلها ببيانات Supabase لو الاتصال نجح.
   --------------------------------------------------------- */
let JOBS = DEMO_JOBS;
let JOB_DETAILS = DEMO_JOB_DETAILS;
