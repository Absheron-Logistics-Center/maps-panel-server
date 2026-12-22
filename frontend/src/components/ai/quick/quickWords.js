// quickWords.js: the words the quick commands understand (1.9.24). Read FIRST, before Gemini.
//
// Add more ways of saying something here; nothing else needs to change. Write words any way
// (with ə ş ç … or without, Cyrillic too): they are turned into the same plain form as what the
// user types (quickCommands.js `plain`). Write a word WITHOUT its ending ("sənədlərə" -> "sened").
// The matcher already forgives, by itself:
//   - any Azerbaijani ending (-lar -lər -ı -ə -ın -ları -lərə -larını -dan …), wrong ones too;
//   - one wrong, missing, extra or swapped letter (two in long words), doubled letters;
//   - ə/ä/e, ı/i, ş/sh, ç/ch, ğ/gh, x/kh, w/v, q/g, upper case, punctuation, Cyrillic letters.
// So only spellings that are further off than that, and other words, need their own line.

/* ---------- the sections: each line is one way to name it (one or more words) ---------- */
export const SECTIONS = {
  diagrams: [
    // Azerbaijani
    'iş axışı', 'iş axını', 'iş axın', 'iş axış', 'axışlar', 'axınlar', 'axış', 'axın', 'diaqram', 'proses', 'proses xəritəsi',
    'xəritə', 'sxem', 'sxemlər', 'iş prosesi', 'biznes proses', 'proseslər', 'axın xəritəsi', 'iş sxemi', 'akış', 'iş akışı',
    // English
    'workflow', 'work flow', 'process', 'process map', 'flow', 'flowchart', 'map', 'diagram', 'chart', 'bpmn',
    // Russian
    'схема', 'диаграмма', 'процесс', 'процессы', 'бизнес процесс', 'карта процессов',
    // far-off slips and mixed writing
    'isaxis', 'isaxin', 'is axsi', 'is axlis', 'is axsis', 'is ahis', 'is ahin', 'is axiz', 'iz axis', 'ish axish', 'ish axin',
    'is akis', 'is axishlari', 'isaxislari', 'diyaqram', 'diaqrm', 'dijaqram', 'diagramm', 'diaqramm', 'diogram', 'dagram',
    'prases', 'proces', 'prosess', 'xerte', 'herite', 'xarita', 'sxm', 'skhem', 'workflw', 'wrkflow', 'flowcart'
  ],
  pdfs: [
    // Azerbaijani
    'normativ sənəd', 'normativ', 'normativlər', 'sənəd', 'sənədlər', 'normativ akt', 'normativ hüquqi', 'reqlament', 'qayda',
    'qaydalar', 'əsasnamə', 'sərəncam', 'qanun', 'qanunvericilik', 'standart', 'prosedur', 'siyasət', 'pdf', 'akt', 'aktlar',
    // English
    'normative', 'normative document', 'regulation', 'regulations', 'policy', 'policies', 'document', 'documents', 'docs',
    'procedure', 'standard', 'rules', 'pdfs',
    // Russian
    'нормативные документы', 'нормативные', 'норматив', 'документы', 'документ', 'регламент', 'положение', 'правила',
    // far-off slips and mixed writing
    'noramtiv', 'normtiv', 'normatv', 'nomrativ', 'normatib', 'narmativ', 'normatif', 'normotiv', 'nrmativ', 'normatyv',
    'normativ snd', 'senedlr', 'snedler', 'sendler', 'senetler', 'sened ler', 'sendeler', 'senadler', 'sanadlar', 'senedleri',
    'sened', 'snd', 'sndlr', 'reglament', 'reqlamet', 'esasname', 'pidief', 'pdflar', 'docum', 'documnt', 'dokument', 'dokumentler'
  ],
  templates: [
    // Azerbaijani
    'şablon', 'şablonlar', 'nümunə', 'nümunələr', 'forma', 'formalar', 'blank', 'blanklar', 'hazır forma', 'nümunə sənəd',
    'boş forma', 'qəlib', 'qəliblər', 'maket', 'ərizə forması', 'ərizə',
    // English
    'template', 'templates', 'form', 'forms', 'sample', 'samples', 'blank form', 'layout',
    // Russian
    'шаблон', 'шаблоны', 'образец', 'образцы', 'бланк', 'бланки', 'форма', 'формы',
    // far-off slips and mixed writing
    'sablo', 'sabon', 'shablon', 'sablin', 'sbalon', 'sablyon', 'sablonn', 'shablo', 'chablon', 'sablan', 'sablun', 'sablom',
    'sablone', 'sabloni', 'sablonlr', 'sablnlar', 'numne', 'numuna', 'nmune', 'templat', 'tempalte', 'tamplate', 'templete',
    'temlate', 'templte', 'tmplate'
  ],
  jobs: [
    // Azerbaijani
    'vəzifə təlimatı', 'vəzifə təlimat', 'təlimat', 'təlimatlar', 'vəzifə', 'vəzifələr', 'vəzifə borcu', 'vəzifə borc', 'vəzifə öhdəlikləri',
    'iş təlimatı', 'iş təsviri', 'vəzifə təsviri', 'öhdəlik', 'öhdəliklər', 'funksional vəzifələr', 'işçi təlimatı', 'kadr',
    'vəzifə bölgüsü', 'vəzifə maaşı',
    // English
    'job description', 'job descriptions', 'job', 'jobs', 'instruction', 'instructions', 'duty', 'duties', 'role', 'roles',
    'position', 'positions', 'responsibilities', 'jd',
    // Russian
    'должностные инструкции', 'должностная инструкция', 'инструкция', 'инструкции', 'должность', 'обязанности',
    // far-off slips and mixed writing
    'vezfe', 'vezifa', 'vazife', 'vazifa', 'vezife', 'vzife', 'vezif', 'vezyfe', 'vezifee', 'telimt', 'tlimat', 'telimatlr',
    'talimat', 'talimatlar', 'telmat', 'teliamt', 'tekimat', 'telimad', 'tilimat', 'telimatlari', 'vezifetelimati',
    'vezife telimatlari', 'vezife tlimat', 'ohdelik', 'ohdelikler', 'jobdescription', 'job descr', 'instrction'
  ],
  home: [
    // Azerbaijani
    'əsas səhifə', 'ana səhifə', 'baş səhifə', 'başlanğıc', 'əsas', 'giriş səhifəsi', 'giriş', 'ev səhifəsi',
    'ilk səhifə', 'bölmələr', 'menyu', 'əsas menyu', 'əvvələ', 'başa',
    // English
    'home', 'home page', 'homepage', 'main page', 'start page', 'main', 'start', 'main menu', 'dashboard', 'hub',
    // Russian
    'главная', 'главная страница', 'домой', 'начало', 'меню',
    // far-off slips and mixed writing
    'esas sehfe', 'esas sefe', 'esas shife', 'esas sehyfe', 'ess sehife', 'esas sehiife', 'esassehife', 'anasehife', 'bassehife', 'esas sayfa', 'ana sayfa', 'hom', 'hoem',
    'homee', 'mian page', 'esa sehife'
  ]
};

export const LABEL = { diagrams: 'İş Axışları', pdfs: 'Normativ Sənədlər', templates: 'Şablonlar', jobs: 'Vəzifə Təlimatları', home: 'Əsas səhifə' };
export const PAGE = { diagrams: 'is-axislari', pdfs: 'normativ-senedler', templates: 'sablonlar', jobs: 'vezife-telimatlari', home: 'home' };

/* ---------- "open / go" ---------- */
export const OPEN = [
  // Azerbaijani (any person or mood: aç, açın, açsana, aça bilərsən, açarsan …)
  'aç', 'açın', 'açıl', 'açar', 'açsana', 'açginən', 'açaq', 'açım', 'aça', 'keç', 'keçid', 'keçir', 'keçək', 'get', 'ged',
  'gedək', 'apar', 'göstər', 'gör', 'qayıt', 'qayıd', 'dön', 'çıx', 'gəl', 'yönləndir', 'bax', 'baxım', 'baxaq', 'çağır', 'gətir',
  // English
  'open', 'go', 'show', 'navigate', 'switch', 'take', 'display', 'back', 'view', 'see', 'visit', 'bring', 'jump',
  // Russian
  'открой', 'открыть', 'открою', 'перейди', 'перейти', 'покажи', 'показать', 'иди', 'вернись', 'назад', 'зайди',
  // far-off slips
  'aac', 'acc', 'ach', 'kecc', 'gostr', 'gstr', 'qayt', 'qyt', 'opne', 'oepn', 'opn', 'shw', 'sohw', 'goster', 'gosder',
  'gozter', 'kech', 'kesh', 'acn', 'acim', 'ac'
];

/* ---------- "its report" ---------- */
export const REPORT = [
  'hesabat', 'hesabatlar', 'cədvəl', 'statistika', 'icmal', 'report', 'reports', 'table', 'sheet', 'stats',
  'statistics', 'отчет', 'отчёт', 'таблица', 'статистика',
  'hesabt', 'hesbat', 'hesabbat', 'xesabat', 'hisabat', 'hesobat', 'hsabat', 'hesabad', 'cedvl', 'repot', 'raport'
];

/* ---------- words that may be around a command and change nothing ---------- */
export const FILLER = [
  'bölmə', 'bölüm', 'səhifə', 'səhifəsi', 'hissə', 'page', 'section', 'tab', 'zəhmət', 'olmasa', 'lütfən', 'please', 'pls',
  'plz', 'xahiş', 'edirəm', 'indi', 'mənə', 'bizə', 'mənim', 'bizim', 'the', 'to', 'my', 'me', 'gemini', 'cemini', 'gemeni',
  'hey', 'salam', 'bir', 'ora', 'oraya', 'buna', 'onu', 'de', 'da', 'həmin', 'menu', 'ok', 'okey', 'oldu', 'tez', 'up', 'belə',
  'yenə', 'geri', 'əvvəlki', 'can', 'you', 'olar', 'olarmı', 'mümkün', 'ki', 'və', 'and', 'into', 'on', 'of', 'a', 'an',
  'now', 'quickly', 'for', 'all', 'hamısı', 'bütün', 'əziz', 'dostum', 'qardaş', 'bəs', 'bir dənə', 'dənə', 'hə', 'bilərsən',
  'bilərsiz', 'bilərsinizmi', 'istəyirəm', 'lazımdır', 'lazım', 'want', 'need', 'would', 'like', 'could', 'just',
  'пожалуйста', 'мне', 'на', 'в', 'страницу', 'раздел',
  // endings typed as a word of their own ("pdf ları", "şablon lara")
  'lar', 'lər', 'ları', 'ləri', 'lara', 'lərə', 'ların', 'lərin', 'larını', 'lərini', 'dan', 'dən', 'da', 'də', 'ya', 'yə', 'ı', 'i', 'u', 'ü', 'ə'
];

/* ---------- a question or a request to make / change something: Gemini answers it ----------
   (checked on the plain form: no ə ş ç, small letters) */
export const NOT_QUICK = /\?|^(ne|niye|nece|hansi|kim|harada|neyi|neler|nedir|varmi|what|why|how|which|who|where|when|is there|are there|do|does|kak|chto|cto|pochemu|pocemu|gde|skolko)\b|\b(ne var|neler var|nedir|nece|neyi|neler|nece dene|nece fayl|yarat|qur|sil|silin|deyis|duzelt|kocur|elave|yaz|axtar|oxu|izah|anlat|xulase|birlesdir|arxiv|endir|export|import|create|delete|remove|rename|move|edit|explain|search|summar|translate|tercume|muqayise|compare|analiz|analyz|haqqinda|barede|about|yukle|upload|download|find|sozday|udali|izmeni|naydi|naiti|komek|yardim|help|kommek)/;

/* ---------- commands for the Gemini panel itself: the whole message is the command ---------- */
export const PANEL = [
  { id: 'newChat', say: ['yeni söhbət', 'yeni söhbətə başla', 'yeni söhbət aç', 'söhbəti təmizlə', 'söhbəti sıfırla', 'təzə söhbət',
    'new chat', 'clear chat', 'reset chat', 'start over', 'новый чат', 'yeni sohbt', 'yni sohbet'], reply: 'Yeni söhbət başladı.' },
  { id: 'liveOn', say: ['canlı aç', 'canlı yandır', 'canlı qoş', 'canlını aç', 'canlını yandır', 'canlı rejim aç', 'live on',
    'turn on live', 'enable live', 'canli ac', 'janli ac'], reply: 'Canlı açıldı.' },
  { id: 'liveOff', say: ['canlı bağla', 'canlı söndür', 'canlını bağla', 'canlını söndür', 'canlı rejim bağla', 'live off',
    'turn off live', 'disable live', 'canli bagla'], reply: 'Canlı bağlandı.' },
  { id: 'deepOn', say: ['dərin aç', 'dərin yandır', 'dərin qoş', 'dərini aç', 'dərin düşün', 'dərin düşünmə aç', 'deep on',
    'think deeper', 'enable deep'], reply: 'Dərin düşünmə açıldı.' },
  { id: 'deepOff', say: ['dərin bağla', 'dərin söndür', 'dərini bağla', 'dərin düşünmə bağla', 'deep off', 'disable deep'],
    reply: 'Dərin düşünmə bağlandı.' },
  { id: 'close', say: ['paneli bağla', 'gemini bağla', 'bağla', 'çıx', 'close', 'close panel', 'закрой', 'baqla', 'bagla', 'gemini get', 'gizlət paneli', 'paneli gizlət'],
    reply: 'Bağlanır.' },
  // 1.9.27
  { id: 'history', say: ['tarixçə', 'tarixçəni aç', 'tarixçəni göstər', 'köhnə söhbətlər', 'əvvəlki söhbətlər', 'söhbət tarixçəsi', 'keçmiş söhbətlər', 'history',
    'chat history', 'old chats', 'история', 'tarixce', 'tarixcə'], reply: 'Tarixçə açılır.' },
  { id: 'learn', say: ['öyrəndikləri', 'öyrəndiklərin', 'öyrəndiklərini göstər', 'qeydlərin', 'yaddaşın', 'memory', 'learned',
    'oyrendikleri'], reply: 'Öyrəndikləri açılır.' },
  { id: 'usage', say: ['model və istifadə', 'istifadə', 'limitlər', 'limitləri göstər', 'token istifadəsi', 'sorğu sayı', 'usage', 'limits', 'quota', 'kvota'],
    reply: 'Model və istifadə açılır.' },
  { id: 'chat', say: ['söhbətə qayıt', 'söhbətə keç', 'söhbəti göstər', 'back to chat', 'chat view'], reply: 'Söhbət.' },
  { id: 'stop', say: ['dayan', 'dayandır', 'kəs', 'stop', 'bəsdir', 'gözlə', 'hold on', 'cancel it', 'стоп', 'хватит', 'dayan dayan'], reply: 'Dayandırıldı.' },
  { id: 'voice', say: ['səsli söhbət', 'səsli rejim', 'səslə danışaq', 'danışaq', 'mikrofonu aç', 'voice mode', 'talk to me', 'голосом'], reply: 'Səsli söhbət açılır.' },
  { id: 'wakeOn', say: ['hey gemini aç', 'hey gemini yandır', 'dinləməni aç', 'wake on'], reply: '"Hey Gemini" açıldı.' },
  { id: 'wakeOff', say: ['hey gemini söndür', 'hey gemini bağla', 'dinləməni dayandır', 'qulaq asma', 'wake off', 'stop listening'], reply: '"Hey Gemini" söndürüldü.' }
];

/* ==========================================================================================
   ACTIONS (1.9.25): "Anbar adlı qrup yarat", "3 nömrəli qrupun içində Gömrük qrupu yarat",
   "4.2-ni sil", "3-cü qrupun adını Logistika et", "4.2-ni 5-ci qovluğa köçür", "gömrük axtar",
   "3 qrupunu pdf yüklə", "3-cü addımı sil", "1-dən 2-yə ox çək", "Sürücü panelini əlavə et" …
   quickActions.js builds from these the same steps Gemini would send, with the numbers on screen.
   ========================================================================================== */
export const ACT = {
  // what is done
  verbs: {
    create: ['yarat', 'düzəlt', 'qur', 'əlavə', 'artır', 'aç yeni', 'yeni', 'təzə', 'create', 'make', 'add new', 'add a', 'add folder', 'add group', 'add step', 'add lane', 'new', 'создай', 'создать', 'добавь', 'новый', 'новая',
      'yarad', 'yarad', 'yaradın', 'yaratın', 'yarat', 'duzelt', 'elave', 'əlavə et', 'quraşdır'],
    delete: ['sil', 'silin', 'poz', 'götür', 'yox et', 'delete', 'remove', 'erase', 'удали', 'удалить', 'убери', 'sill', 'sı', 'silsene'],
    archive: ['arxivlə', 'arxivə', 'archive', 'в архив'],
    rename: ['adlandır', 'adını', 'adını dəyiş', 'ad ver', 'ad qoy', 'rename', 'name it', 'call it', 'переименуй', 'назови', 'adlandir', 'adini'],
    move: ['köçür', 'daşı', 'apar', 'keçir', 'yerləşdir', 'qoy', 'at', 'move', 'put', 'drag', 'перемести', 'перенеси', 'kocur', 'kocurt', 'dasi'],
    open: ['aç', 'göstər', 'gir', 'bax', 'open', 'show', 'view', 'открой', 'покажи'],
    search: ['axtar', 'tap', 'süz', 'filtr', 'filtrlə', 'search', 'find', 'filter', 'look for', 'найди', 'поиск', 'ищи', 'axtarış'],
    export: ['yüklə', 'endir', 'çıxar', 'ixrac', 'export', 'download', 'save as', 'скачай', 'выгрузи', 'экспорт', 'yukle', 'endirt'],
    merge: ['birləşdir', 'birlesdir', 'cəmlə', 'merge', 'combine', 'join', 'объедини'],
    connect: ['bağla', 'birləşdir', 'ox çək', 'çək', 'qoş', 'connect', 'link', 'arrow', 'соедини', 'xətt çək', 'ox qoy'],
    save: ['yadda saxla', 'saxla', 'yaddaşa yaz', 'save', 'сохрани', 'yadda sakla', 'saxlayın'],
    present: ['təqdimat', 'təqdim et', 'prezentasiya', 'present', 'presentation', 'slide show', 'презентация'],
    relayout: ['səliqəyə sal', 'səliqələ', 'düzəlt', 'nizamla', 'sırala', 'yerləşdir', 'layout', 'tidy', 'arrange', 'auto layout', 'выровняй', 'упорядочи', 'seliqeye sal'],
    logout: ['çıxış et', 'çıxış', 'hesabdan çıx', 'sistemdən çıx', 'log out', 'logout', 'sign out', 'выйди', 'выход', 'cixis', 'cıxış'],
    restore: ['geri qaytar', 'qaytar', 'bərpa et', 'bərpa', 'restore', 'unarchive', 'восстанови', 'верни']
  },
  // what it is done to
  nouns: {
    group: ['qrup', 'qovluq', 'papka', 'bölmə', 'kateqoriya', 'şöbə qovluğu', 'group', 'folder', 'directory', 'category', 'папка', 'группа', 'grup', 'gurup', 'qurup', 'govlug', 'qovlug', 'qovluğ'],
    diagram: ['diaqram', 'sxem', 'proses', 'iş axışı', 'axış', 'axın', 'xəritə', 'diagram', 'process', 'workflow', 'flow', 'chart', 'flowchart', 'схема', 'диаграмма', 'процесс', 'diyaqram', 'diaqrm', 'prosess'],
    lane: ['panel', 'zolaq', 'sütun', 'icraçı', 'iştirakçı', 'rol', 'lane', 'swimlane', 'column', 'actor', 'дорожка', 'роль', 'panl'],
    node: ['addım', 'qutu', 'blok', 'node', 'mərhələ', 'element', 'fiqur', 'step', 'box', 'block', 'shape', 'шаг', 'блок', 'adım', 'addim', 'qutusu'],
    edge: ['ox', 'xətt', 'əlaqə', 'bağlantı', 'arrow', 'edge', 'line', 'link', 'connection', 'стрелка', 'связь', 'oxu', 'oxlar'],
    text: ['mətn', 'yazı', 'mətni', 'yazısı', 'text', 'label', 'текст', 'metn'],
    title: ['ad', 'adı', 'adını', 'başlıq', 'title', 'name', 'название', 'имя'],
    archiveView: ['arxiv', 'arxivi', 'arxivlər', 'archive', 'archived', 'архив'],
    row: ['sətir', 'sətri', 'sətr', 'sətirlər', 'sıra', 'cərgə', 'row', 'rows', 'line', 'строка', 'строку', 'setir', 'setri', 'satır'],
    file: ['fayl', 'sənəd', 'pdf', 'şablon', 'təlimat', 'blank', 'nümunə', 'file', 'document', 'doc', 'template', 'файл', 'документ', 'fayil', 'sened'],
    status: ['status', 'statusu', 'vəziyyət', 'state', 'статус']
  },
  // statuses: İş Axışları (process), Normativ Sənədlər / Şablonlar (doc), Vəzifə Təlimatları (jobs)
  statuses: {
    process: {
      progress: ['planlaşdırılır', 'planlaşdırılmış', 'plan', 'planda', 'planned', 'planning'],
      prep: ['hazırlıq', 'hazırlanır', 'hazırlıq prosesində', 'hazırlıq prosesindədir', 'preparing', 'in preparation'],
      notdone: ['müzakirə', 'müzakirədədir', 'müzakirədə', 'discussion', 'under discussion', 'review'],
      done: ['təsdiqlənmiş', 'təsdiqləndi', 'təsdiq olundu', 'təsdiq edildi', 'təsdiqli', 'approved', 'done', 'утвержден'],
      cancelled: ['ləğv edilmiş', 'ləğv edildi', 'ləğv olundu', 'cancelled', 'canceled', 'отменен']
    },
    doc: {
      progress: ['planlaşdırılır', 'plan', 'planned'],
      prep: ['hazırlıq', 'hazırlıq prosesində', 'hazırlanır', 'preparing'],
      notdone: ['müzakirə', 'müzakirədədir', 'discussion'],
      sign: ['imza', 'imzada', 'imza prosesindədir', 'imzalanır', 'signing', 'signature'],
      done: ['təsdiq edildi', 'təsdiqlənmiş', 'təsdiqləndi', 'approved', 'done'],
      cancelled: ['ləğv edildi', 'ləğv edilmiş', 'cancelled'],
      renew: ['yeniləcək', 'yenilənəcək', 'yenilənməli', 'renew', 'to renew']
    },
    jobs: {
      exists: ['mövcuddur', 'mövcud', 'var', 'exists', 'available'],
      missing: ['mövcud deyil', 'yoxdur', 'yox', 'missing', 'absent']
    }
  },
  // the screen's own buttons and windows (quickUi.js): said alone (+ "aç" / filler words)
  ui: [
    { id: 'dialogSave', scope: 'dialog', say: ['saxla', 'yadda saxla', 'təsdiq et', 'təsdiqlə', 'ok', 'oldu', 'hazırdır', 'save', 'confirm', 'apply', 'сохрани'],
      find: ['Saxla', 'Yadda saxla', 'Təsdiq', 'Təsdiq et', 'Bəli', 'OK', 'Yarat', 'Əlavə et', 'Göndər'], reply: 'Saxlanılır.' },
    { id: 'dialogCancel', scope: 'dialog', say: ['ləğv et', 'ləğv', 'imtina', 'bağla', 'pəncərəni bağla', 'cancel', 'close', 'закрой', 'отмена'],
      find: ['Ləğv et', 'Ləğv', 'İmtina', 'Bağla', 'Xeyr'], reply: 'Bağlandı.' },
    { id: 'solve', scope: 'dialog', say: ['həll olundu', 'həll et', 'həll edildi', 'tamamla', 'yenidən aç', 'resolve', 'resolved', 'mark done'],
      find: ['Həll olundu', 'Yenidən aç'], reply: 'Şərhin vəziyyəti dəyişdi.' },
    { id: 'dialogDelete', scope: 'dialog', say: ['sil', 'şərhi sil', 'bunu sil', 'delete', 'delete it'], find: ['Sil'], reply: 'Silinir.' },
    { id: 'fit', scope: 'page', say: ['tam en', 'tam ekran', 'ekrana sığdır', 'sığdır', 'full width', 'fit', 'fit to screen', 'klassik', 'klassik görünüş'],
      find: ['Tam en', 'Klassik'], reply: 'Görünüş dəyişdi.' },
    { id: 'present', scope: 'page', say: ['təqdimat', 'təqdimatı başlat', 'təqdimat rejimi', 'present', 'presentation', 'slide show'], find: ['Təqdimat'], reply: 'Təqdimat başlayır.' },
    { id: 'presentExit', scope: 'page', say: ['təqdimatdan çıx', 'təqdimatı bitir', 'exit presentation'], find: ['Təqdimatdan çıx'], reply: 'Təqdimat bitdi.' },
    { id: 'edit', scope: 'page', say: ['redaktə et', 'redaktə', 'redaktə rejimi', 'düzəliş et', 'edit', 'edit mode', 'редактировать'], find: ['Redaktə et'], reply: 'Redaktə rejimi açılır.' },
    { id: 'view', scope: 'page', say: ['baxış', 'baxış rejimi', 'redaktəni bitir', 'view mode', 'stop editing'], find: ['Baxış'], reply: 'Baxış rejimi.' },
    { id: 'tabTitle', scope: 'page', edit: true, say: ['başlıq', 'başlıq paneli', 'title panel'], find: ['Başlıq'], reply: 'Başlıq açılır.' },
    { id: 'tabTheme', scope: 'page', edit: true, say: ['rəng seçimi', 'rənglər', 'rəng', 'colors', 'theme'], find: ['Rəng Seçimi'], reply: 'Rəng seçimi açılır.' },
    { id: 'tabLanes', scope: 'page', edit: true, say: ['sütunlar', 'panellər', 'columns', 'lanes'], find: ['Sütunlar'], reply: 'Sütunlar açılır.' },
    { id: 'tabNodes', scope: 'page', edit: true, say: ['proseslər', 'addımlar', 'fiqurlar', 'shapes', 'steps'], find: ['Proseslər'], reply: 'Proseslər açılır.' },
    { id: 'tabEdges', scope: 'page', edit: true, say: ['oxlar', 'oxlar paneli', 'arrows', 'edges'], find: ['Oxlar'], reply: 'Oxlar açılır.' },
    { id: 'tabShare', scope: 'page', edit: true, say: ['paylaş', 'paylaşım', 'share', 'export panel'], find: ['Paylaş'], reply: 'Paylaş açılır.' },
    { id: 'commentsShow', scope: 'page', say: ['şərhləri göstər', 'şərhləri aç', 'show comments'], find: ['Şərhləri göstər'], reply: 'Şərhlər göstərilir.' },
    { id: 'commentsHide', scope: 'page', say: ['şərhləri gizlət', 'şərhləri bağla', 'hide comments'], find: ['Şərhləri gizlət'], reply: 'Şərhlər gizləndi.' },
    { id: 'solvedShow', scope: 'page', say: ['həll olunanları göstər', 'show resolved'], find: ['Həll olunanları göstər'], reply: 'Həll olunanlar göstərilir.' },
    { id: 'solvedHide', scope: 'page', say: ['həll olunanları gizlət', 'hide resolved'], find: ['Həll olunanları gizlət'], reply: 'Həll olunanlar gizləndi.' },
    { id: 'collapseAll', scope: 'page', say: ['hamısını bağla', 'hamısını yığ', 'qovluqları bağla', 'collapse all'], find: ['Hamısını bağla', 'Hamısını yığ'], reply: 'Qovluqlar bağlandı.' },
    { id: 'expandAll', scope: 'page', say: ['hamısını aç', 'qovluqları aç', 'expand all'], find: ['Hamısını aç'], reply: 'Qovluqlar açıldı.' },
    { id: 'undo', scope: 'page', say: ['geri al', 'geriyə al', 'son dəyişikliyi geri al', 'sonuncunu geri al', 'undo', 'ctrl z', 'отмени', 'geri qaytar dəyişikliyi'], find: ['Geri al'], reply: 'Geri alındı.' },
    { id: 'redo', scope: 'page', say: ['irəli al', 'yenidən et', 'təkrar et', 'redo', 'ctrl y', 'верни обратно'], find: ['İrəli al'], reply: 'İrəli alındı.' },
    { id: 'zoomIn', scope: 'page', say: ['böyüt', 'yaxınlaşdır', 'daha böyük', 'böyüt ekranı', 'zoom in', 'bigger', 'увеличь'], find: ['Böyüt'], reply: 'Böyüdüldü.' },
    { id: 'zoomOut', scope: 'page', say: ['kiçilt', 'uzaqlaşdır', 'daha kiçik', 'kiçilt ekranı', 'zoom out', 'smaller', 'уменьши'], find: ['Kiçilt'], reply: 'Kiçildildi.' },
    { id: 'print', scope: 'page', say: ['çap et', 'çap', 'çapa ver', 'printerə göndər', 'print', 'печать', 'распечатай'], do: 'print', reply: 'Çap pəncərəsi açılır.' },
    { id: 'back', scope: 'page', say: ['geri qayıt', 'geri get', 'əvvəlki səhifə', 'əvvəlki səhifəyə qayıt', 'go back', 'back', 'назад'], do: 'back', reply: 'Əvvəlki səhifə.' },
    { id: 'forward', scope: 'page', say: ['irəli get', 'növbəti səhifə', 'go forward', 'forward', 'вперед'], do: 'forward', reply: 'Növbəti səhifə.' },
    { id: 'reload', scope: 'page', say: ['səhifəni yenilə', 'yenilə', 'təzələ', 'refresh', 'reload', 'f5', 'обнови'], do: 'reload', reply: 'Səhifə yenilənir.' },
    { id: 'scrollTop', scope: 'page', say: ['ən yuxarı', 'ən yuxarı qalx', 'başa qalx', 'səhifənin başına', 'scroll to top', 'top of page', 'наверх'], do: 'scrollTop', reply: 'Yuxarı.' },
    { id: 'scrollBottom', scope: 'page', say: ['ən aşağı', 'ən aşağı en', 'səhifənin sonuna', 'sona en', 'scroll to bottom', 'bottom of page', 'вниз до конца'], do: 'scrollBottom', reply: 'Aşağı.' },
    { id: 'scrollUp', scope: 'page', say: ['yuxarı sürüşdür', 'bir az yuxarı', 'yuxarı', 'scroll up', 'выше'], do: 'scrollUp', reply: 'Yuxarı.' },
    { id: 'scrollDown', scope: 'page', say: ['aşağı sürüşdür', 'bir az aşağı', 'aşağı', 'scroll down', 'ниже'], do: 'scrollDown', reply: 'Aşağı.' },
    { id: 'nextStep', scope: 'page', say: ['növbəti addım', 'sonrakı addım', 'növbəti', 'next step', 'next', 'дальше'], do: 'key:ArrowRight', reply: 'Növbəti.' },
    { id: 'prevStep', scope: 'page', say: ['əvvəlki addım', 'əvvəlki', 'previous step', 'previous', 'назад шаг'], do: 'key:ArrowLeft', reply: 'Əvvəlki.' },
    { id: 'copyLink', scope: 'page', say: ['linki kopyala', 'ünvanı kopyala', 'səhifənin linki', 'copy link', 'copy url', 'скопируй ссылку'], do: 'copyLink', reply: 'Link kopyalandı.' },
    { id: 'escape', scope: 'page', say: ['esc', 'escape', 'pəncərədən çıx'], do: 'key:Escape', reply: 'Bağlandı.' },
    { id: 'newRow', scope: 'page', say: ['yeni sətir', 'yeni sətir əlavə et', 'sətir əlavə et', 'sətir artır', 'yeni sətir aç', 'add row', 'new row', 'новая строка'], find: ['Yeni sətir'], reply: 'Yeni sətir.' },
    { id: 'importExcel', scope: 'page', say: ['excel-dən idxal et', 'exceldən idxal', 'excel idxal', 'idxal et', 'exceldən yüklə', 'import excel', 'import from excel', 'импорт'], find: ['Excel-dən idxal et'], reply: 'Excel-dən idxal açılır.' }
  ],
  // instant answers without Gemini (quickInfo.js, 1.9.27)
  info: {
    greet: ['salam', 'salamlar', 'salam aleykum', 'sabahın xeyir', 'günortan xeyir', 'axşamın xeyir', 'hello', 'hi', 'good morning', 'привет', 'здравствуй', 'sabahınız xeyir', 'salam gemini', 'hey gemini'],
    thanks: ['sağ ol', 'sağol', 'çox sağ ol', 'təşəkkür', 'təşəkkürlər', 'təşəkkür edirəm', 'minnətdaram', 'eyvallah', 'thanks', 'thank you', 'спасибо', 'əla', 'super', 'oldu sağ ol', 'afərin'],
    time: ['saat neçədir', 'saat neçə', 'vaxt neçədir', 'indi saat neçədir', 'what time is it', 'который час', 'сколько времени'],
    date: ['bu gün nə tarixdir', 'bu gün neçəsidir', 'bu gün hansı gündür', 'tarix nədir', 'bugünkü tarix', 'bu gün ayın neçəsidir', 'what day is it', 'what is the date', 'какое сегодня число'],
    help: ['nə edə bilərsən', 'nə bacarırsan', 'nələri edə bilərsən', 'əmrlər', 'əmrləri göstər', 'hansı əmrlər var', 'kömək', 'kömək et', 'help', 'what can you do', 'commands', 'что ты умеешь'],
    who: ['sən kimsən', 'kimsən', 'adın nədir', 'who are you', 'кто ты'],
    count: ['neçə', 'neçə dənə', 'neçə ədəd', 'nə qədər', 'cəmi neçə', 'how many', 'сколько']
  },
  // writing into the open window ("cavab yaz Sabah baxaram", "adı Logistika olsun") and the search box
  // short names people use for folders, departments and features: said word -> the words of the name
  aliases: {
    hr: 'insan resursları', pr: 'ictimaiyyətlə əlaqələr', qa: 'keyfiyyətə nəzarət', qc: 'keyfiyyətə nəzarət', it: 'informasiya texnologiyaları',
    ikt: 'informasiya texnologiyaları', mühasib: 'mühasibatlıq', maliyyə: 'mühasibatlıq', finance: 'mühasibatlıq', legal: 'hüquq', law: 'hüquq',
    hüquqi: 'hüquq', logistika: 'logistikası', anbar: 'anbar', sklad: 'anbar', warehouse: 'anbar', marketing: 'marketinq', pm: 'layihələrin idarə olunması',
    layihə: 'layihələrin', project: 'layihələrin', business: 'biznes', international: 'beynəlxalq', domestic: 'daxili', transport: 'daşımalar',
    daşıma: 'daşımalar', quality: 'keyfiyyətə', setem: 'sətəm', təhlükəsizlik: 'sətəm'
  },
  write: ['yaz', 'cavab yaz', 'cavab ver', 'daxil et', 'göndər', 'write', 'type', 'reply', 'send', 'напиши', 'ответь'],
  send: ['göndər', 'send', 'отправь'],
  clear: ['təmizlə', 'sil', 'boşalt', 'clear', 'reset', 'очисти'],
  // small words that finish a sentence: "adını X et", "təsdiqlənmiş olsun", "X qoy"
  helpers: ['et', 'edin', 'elə', 'eylə', 'olsun', 'olacaq', 'qoy', 'qoyun', 'ver', 'dəyiş', 'dəyişdir', 'yap', 'yaz', 'change', 'set', 'make',
    'сделай', 'поставь', 'измени'],
  // download formats
  formats: {
    pdf: ['pdf', 'pidief', 'pdef', 'pedeef', 'пдф'],
    visio: ['visio', 'vizio', 'vsdx', 'vsd', 'визио', 'vizyo'],
    word: ['word', 'vord', 'docx', 'doc', 'ворд'],
    excel: ['excel', 'eksel', 'xlsx', 'xls', 'эксель', 'ekcel'],
    json: ['json', 'ceyson', 'джейсон']
  },
  // "içinə / içində / altına", "ən üstə", "arasında", "dən … ə", "adlı"
  marks: {
    inside: ['içinə', 'içində', 'içərisinə', 'içərisində', 'daxilinə', 'daxilində', 'altına', 'altında', 'alt', 'inside', 'into', 'in', 'under', 'within', 'внутри', 'в'],
    top: ['ən üst', 'ən üstə', 'yuxarı səviyyə', 'üst səviyyə', 'kök', 'ana səviyyə', 'top level', 'root', 'top', 'наверх'],
    named: ['adlı', 'adında', 'adlanan', 'deyilən', 'named', 'called', 'titled', 'под названием', 'с именем'],
    number: ['nömrəli', 'nömrə', 'saylı', 'sayılı', 'number', 'no', 'nr', 'номер', 'nomreli', 'nomreli'],
    between: ['arasında', 'arasındakı', 'arası', 'between', 'между'],
    point: ['nöqtə', 'point', 'dot', 'точка', 'noqte'],
    to: ['to', 'ilə', 'və', 'and', 'with']
  },
  // number words ("üçüncü qrup", "dörd nöqtə iki")
  numbers: {
    1: ['bir', 'birinci', 'one', 'first'], 2: ['iki', 'ikinci', 'two', 'second'], 3: ['üç', 'üçüncü', 'three', 'third'],
    4: ['dörd', 'dördüncü', 'four', 'fourth'], 5: ['beş', 'beşinci', 'five', 'fifth'], 6: ['altı', 'altıncı', 'six', 'sixth'],
    7: ['yeddi', 'yeddinci', 'seven', 'seventh'], 8: ['səkkiz', 'səkkizinci', 'eight', 'eighth'], 9: ['doqquz', 'doqquzuncu', 'nine', 'ninth'],
    10: ['on', 'onuncu', 'ten', 'tenth'], 11: ['on bir', 'eleven'], 12: ['on iki', 'twelve'], 20: ['iyirmi', 'twenty'], 30: ['otuz', 'thirty']
  },
  // the end of a number said as a word: "3-cü", "3-ü", "4.2-ni", "4.2-nin", "5-ə"
  numberEnds: ['cü', 'cu', 'ci', 'cı', 'ncı', 'nci', 'üncü', 'uncu', 'inci', 'ıncı', 'ü', 'u', 'i', 'ı', 'nı', 'ni', 'nu', 'nü', 'ın', 'in', 'un', 'ün',
    'nın', 'nin', 'nun', 'nün', 'ə', 'a', 'yə', 'ya', 'nə', 'na', 'də', 'da', 'dən', 'dan', 'də', 'th', 'st', 'nd', 'rd', 'ый', 'ой', 'й'],
};

/* ---------- every command, with an example: the developer page shows this list ---------- */
export const CATALOG = [
  { group: 'Səhifələr', id: 'page', say: 'normativ sənədləri aç · şablonlara keç · open templates · открой шаблоны', does: 'Bölməni açır' },
  { group: 'Səhifələr', id: 'page:hesabat', say: 'vəzifə təlimatlarının hesabatını aç · hesabatı aç', does: 'Bölmənin hesabatını açır' },
  { group: 'Səhifələr', id: 'page:home', say: 'əsas səhifəyə qayıt · go home', does: 'Əsas səhifə' },
  { group: 'Panel', id: 'panel:newChat', say: 'yeni söhbət · new chat', does: 'Yeni söhbət' },
  { group: 'Panel', id: 'panel:live', say: 'canlını aç · canlını bağla', does: 'Canlı rejimi' },
  { group: 'Panel', id: 'panel:deep', say: 'dərin aç · dərin bağla', does: 'Dərin düşünmə' },
  { group: 'Panel', id: 'panel:close', say: 'paneli bağla', does: 'Paneli bağlayır' },
  { group: 'İş Axışları siyahısı', id: 'create_group', say: 'Anbar adlı qrup yarat · yeni qovluq Gömrük · 3 nömrəli qrupun içində Gömrük qrupu yarat', does: 'Qovluq yaradır (dərhal)' },
  { group: 'İş Axışları siyahısı', id: 'create_groups', say: '3-cü qovluğun içində 5 qovluq yarat', does: 'Bir neçə qovluq (Yeni qovluq 1, 2 …)' },
  { group: 'İş Axışları siyahısı', id: 'rename_group', say: '3-cü qrupun adını Logistika et · 3 qrupunu Logistika adlandır', does: 'Qovluğun adı (dərhal)' },
  { group: 'İş Axışları siyahısı', id: 'move_group', say: '3 qrupunu 5 qrupunun içinə köçür · 3.2-ni ən üstə köçür', does: 'Qovluğu köçürür (təsdiq)' },
  { group: 'İş Axışları siyahısı', id: 'delete_group', say: '3 nömrəli qrupu sil · Anbar qovluğunu sil', does: 'Qovluğu silir, diaqramları arxivə (təsdiq)' },
  { group: 'İş Axışları siyahısı', id: 'open_diagram', say: '4.2-ni aç · Anbar qəbulu diaqramını aç', does: 'Diaqramı açır' },
  { group: 'İş Axışları siyahısı', id: 'create_diagram', say: '3 qrupunda Mal qəbulu adlı diaqram yarat', does: 'Boş diaqram yaradır (dərhal)' },
  { group: 'İş Axışları siyahısı', id: 'rename_diagram', say: '4.2-nin adını Mal qəbulu et', does: 'Diaqramın adı (dərhal)' },
  { group: 'İş Axışları siyahısı', id: 'move_diagram', say: '4.2-ni 5-ci qovluğa köçür', does: 'Diaqramı köçürür (təsdiq)' },
  { group: 'İş Axışları siyahısı', id: 'delete_diagram', say: '4.2-ni sil · 4.2-ni arxivə göndər', does: 'Arxivə köçürür (təsdiq)' },
  { group: 'İş Axışları siyahısı', id: 'merge_diagrams', say: '4.1 və 4.2-ni birləşdir', does: 'Yeni birləşmiş diaqram (təsdiq)' },
  { group: 'İş Axışları siyahısı', id: 'export', say: '3 qrupunu pdf yüklə · 4.2-ni visio kimi endir · 3-cü qovluğu word yüklə', does: 'Yükləmə menyusunu işə salır' },
  { group: 'İş Axışları siyahısı', id: 'filter', say: 'gömrük axtar · axtar anbar · axtarışı təmizlə', does: 'Axtarış sahəsi' },
  { group: 'İş Axışları siyahısı', id: 'open_archive', say: 'arxivi aç', does: 'Arxivlənmiş diaqramlar' },
  { group: 'Açıq diaqram', id: 'save', say: 'yadda saxla · save', does: 'Saxlayır' },
  { group: 'Açıq diaqram', id: 'relayout', say: 'səliqəyə sal · oxları səliqəyə sal', does: 'Yerləşmə / oxlar' },
  { group: 'Açıq diaqram', id: 'present', say: 'təqdimatı başlat', does: 'Təqdimat rejimi' },
  { group: 'Açıq diaqram', id: 'add_lane', say: 'Sürücü panelini əlavə et · yeni panel Anbar', does: 'Panel əlavə edir' },
  { group: 'Açıq diaqram', id: 'delete_lane', say: 'Sürücü panelini sil', does: 'Paneli silir (təsdiq)' },
  { group: 'Açıq diaqram', id: 'update_node', say: '3-cü addımın mətnini Sənədi yoxla et', does: 'Addımın mətni' },
  { group: 'Açıq diaqram', id: 'delete_node', say: '3-cü addımı sil', does: 'Addımı silir (təsdiq)' },
  { group: 'Açıq diaqram', id: 'add_edge', say: '1-dən 2-yə ox çək · 3 ilə 5-i bağla', does: 'Ox çəkir' },
  { group: 'Açıq diaqram', id: 'delete_edge', say: '1 ilə 2 arasındakı oxu sil', does: 'Oxu silir' },
  { group: 'Açıq diaqram', id: 'set_title', say: 'adını Mal qəbulu et', does: 'Diaqramın adı' },
  { group: 'Açıq diaqram', id: 'export_open', say: 'pdf yüklə · visio kimi endir', does: 'Açıq diaqramı yükləyir' },
  { group: 'Açıq diaqram', id: 'archive_open', say: 'bu diaqramı arxivə göndər', does: 'Arxivə (təsdiq)' },
  { group: 'Hesabat', id: 'export_excel', say: 'excelə çıxar · excel yüklə', does: 'Görünən sətirlər Excel-ə' },
  { group: 'İş Axışları siyahısı', id: 'set_status', say: '3.1-i təsdiqlənmiş et · 3.2 müzakirədədir · 3.4 statusunu planlaşdırılır et', does: 'Diaqramın statusu (dərhal)' },
  { group: 'Bölmələr (Normativ, Şablon, Təlimat)', id: 'folder_add', say: 'Gömrük adlı qovluq yarat · 3-cü qovluğun içində Tranzit qovluğu yarat', does: 'Qovluq (dərhal)' },
  { group: 'Bölmələr (Normativ, Şablon, Təlimat)', id: 'folder_rename', say: '3-cü qovluğun adını Logistika et', does: 'Qovluğun adı (dərhal)' },
  { group: 'Bölmələr (Normativ, Şablon, Təlimat)', id: 'folder_move', say: '3.2-ni 5-ci qovluğa köçür · 3.2 qovluğunu ən üstə köçür', does: 'Qovluğu köçürür (təsdiq)' },
  { group: 'Bölmələr (Normativ, Şablon, Təlimat)', id: 'folder_delete', say: '3 nömrəli qovluğu sil', does: 'Qovluq silinir, fayllar arxivə (təsdiq)' },
  { group: 'Bölmələr (Normativ, Şablon, Təlimat)', id: 'file_status', say: '3.1-i təsdiq edildi et · 3.2 imzadadır · 4.1 mövcud deyil', does: 'Faylın statusu (dərhal)' },
  { group: 'Bölmələr (Normativ, Şablon, Təlimat)', id: 'file_rename', say: '3.1-in adını Gömrük qaydaları et', does: 'Faylın adı (dərhal)' },
  { group: 'Bölmələr (Normativ, Şablon, Təlimat)', id: 'file_move', say: '3.1-i 5-ci qovluğa köçür', does: 'Faylı köçürür (təsdiq)' },
  { group: 'Bölmələr (Normativ, Şablon, Təlimat)', id: 'file_archive', say: '3.1-i arxivə göndər · 3.1-i sil', does: 'Arxivə (təsdiq)' },
  { group: 'Ekran', id: 'search', say: 'gömrük axtar · axtar 3.2 · axtarışı təmizlə · "axtar" (soruşur: nə axtarım?)', does: 'Səhifənin axtarış qutusu' },
  { group: 'Ekran', id: 'dialog', say: 'saxla · ləğv et · bağla · adı Logistika olsun · Gömrük yaz', does: 'Açıq pəncərə (adlandır, yeni qovluq …)' },
  { group: 'Ekran', id: 'comment', say: 'cavab yaz Sabah baxaram · həll olundu · şərhi sil · bağla', does: 'Açıq şərh' },
  { group: 'Ekran', id: 'toolbar', say: 'redaktə et · baxış · tam en · təqdimat · başlıq · rəng seçimi · sütunlar · proseslər · oxlar · paylaş', does: 'Diaqramın düymələri' },
  { group: 'Ekran', id: 'comments_bar', say: 'şərhləri göstər · şərhləri gizlət · həll olunanları göstər', does: 'Şərhlər paneli' },
  { group: 'Soruşur', id: 'ask', say: 'qovluq yarat → "Adı nə olsun?" · axtar → "Nə axtarım?" · sil → "Hansını?"', does: 'Çatışmayanı soruşur, növbəti cavabla edir' },
  { group: 'Panel', id: 'panel:sections', say: 'tarixçəni aç · öyrəndikləri · limitlər · söhbətə qayıt', does: 'Panelin bölmələri' },
  { group: 'Panel', id: 'panel:stop', say: 'dayan · dayandır · stop', does: 'Gemini-nin cavabını dayandırır' },
  { group: 'Panel', id: 'panel:voice', say: 'səsli söhbət · hey gemini söndür · hey gemini aç', does: 'Səs və "Hey Gemini"' },
  { group: 'Açıq diaqram', id: 'undo', say: 'geri al · irəli al · son dəyişikliyi geri al', does: 'Geri / irəli al düymələri' },
  { group: 'Açıq diaqram', id: 'zoom', say: 'böyüt · kiçilt · yaxınlaşdır · uzaqlaşdır', does: 'Miqyas' },
  { group: 'Açıq diaqram', id: 'presentSteps', say: 'növbəti addım · əvvəlki addım · təqdimatdan çıx', does: 'Təqdimatda addımlar' },
  { group: 'Ekran', id: 'browser', say: 'geri qayıt · irəli get · səhifəni yenilə · çap et · linki kopyala', does: 'Brauzer əməliyyatları' },
  { group: 'Ekran', id: 'scroll', say: 'ən yuxarı · ən aşağı · aşağı sürüşdür · yuxarı sürüşdür', does: 'Səhifəni sürüşdürür' },
  { group: 'Dərhal cavab', id: 'count', say: 'neçə diaqram var · neçə qovluq var · 3-cü qovluqda neçə diaqram var · hüquq qovluğunda neçə diaqram var · neçə təsdiqlənmiş diaqram var · imzada olan neçə sənəd var', does: 'Səhifənin öz datasından sayır' },
  { group: 'Dərhal cavab', id: 'timeDate', say: 'saat neçədir · bu gün nə tarixdir', does: 'Saat və tarix' },
  { group: 'Dərhal cavab', id: 'talk', say: 'salam · sağ ol · nə edə bilərsən · sən kimsən', does: 'Qısa cavab' },
  { group: 'Bir neçə əmr', id: 'chain', say: 'birinci qrupu aç, sonra 1.4-ü aç · 3-cü qovluğu aç və 3.1-i müzakirədədir et · hüquq dep aç sonra 2-ci iş axışını aç', does: 'Bir cümlədə ardıcıl əmrlər (vergül, "sonra", "və")' },
  { group: 'Bir neçə əmr', id: 'inner', say: 'birinci qovluqdakı dördüncü iş axışını aç · 1-ci qovluğun 4-cü diaqramı · 4-cü iş axışını aç (son qovluqda)', does: 'Qovluğun içindəki nömrə ilə (→ 1.4)' },
  { group: 'İş Axışları siyahısı', id: 'group_status', say: 'üçüncü qrupun statusunu təsdiqlənmiş et · 3-cü qovluğun hamısını müzakirəyə göndər', does: 'Qovluqdakı bütün diaqramların statusu (3-dən çoxsa təsdiq)' },
  { group: 'Hesabat', id: 'rows', say: '2-ci sətri təsdiqlənmiş et · 3 və 5-i mövcuddur et · 4-cü sətri statussuz et · 7-ci sətri arxivə göndər · 8-ci sətri sil', does: 'Sətirlər nömrə ilə (silmə və arxiv təsdiqlə)' },
  { group: 'Hesabat', id: 'chips', say: 'mövcud deyil olanları göstər · statussuzları göstər · hamısını göstər · cədvəldə gömrük axtar', does: 'Status filtri və axtarış' },
  { group: 'Hesabat', id: 'table', say: 'yeni sətir · Baş mütəxəssis adlı yeni sətir əlavə et · excel-dən idxal et · hamısını təmizlə', does: 'Cədvəl düymələri (təmizləmə təsdiqlə)' },
  { group: 'Səs', id: 'barge', say: 'Gemini danışarkən danışmağa başlayın', does: 'Cavab dayanır, dərhal sizi dinləyir' },
  { group: 'Səs', id: 'done', say: 'bitdi · bitti · vsyo · bəsdir · sağ ol · bu qədər', does: 'Səsli söhbəti bağlayır' },
  { group: 'Hər yerdə', id: 'logout', say: 'çıxış et · log out', does: 'Hesabdan çıxış (təsdiq)' }
];

/* ==========================================================================================
   MORE WORDS (1.9.27): colloquial Azerbaijani, Turkish-style, Russian and English forms, and
   misspellings too far off for the automatic forgiving. Added to the lists above at load.
   ========================================================================================== */
const MORE = {
  sections: {
    diagrams: ['iş axınları', 'axın sxemi', 'proses sxemi', 'proses xəritələri', 'biznes proseslər', 'iş prosesləri', 'iş qaydası', 'axınlar', 'işlər',
      'akış şeması', 'süreç', 'süreçler', 'iş akışları', 'is akislari', 'process maps', 'business processes', 'flows', 'diagrams', 'workflows',
      'процессы', 'бизнес-процессы', 'схемы процессов', 'потоки', 'ish axislari', 'is axislari', 'isaxislar', 'is axislar', 'iş axşları', 'iş axıları', 'is axıları',
      'diaqramlar', 'diyagram', 'diyagramlar', 'diagramlar', 'sxemler', 'prosesler', 'prossesler', 'proseslr', 'xeritler', 'xeriteler'],
    pdfs: ['normativlər', 'normativ aktlar', 'normativ baza', 'qanunlar', 'qaydalar', 'reqlamentlər', 'əsasnamələr', 'sərəncamlar', 'əmrlər və sərəncamlar',
      'hüquqi sənədlər', 'rəsmi sənədlər', 'mevzuat', 'yönetmelik', 'yönetmelikler', 'belgeler', 'belge', 'dokümanlar', 'normative acts', 'regulations',
      'legal documents', 'policies', 'нормативка', 'нормативные акты', 'положения', 'регламенты', 'документация', 'normativ senedler', 'normatv senedler',
      'normatıv', 'normatif belgeler', 'normativ senet', 'normativ sened', 'normativ snedler', 'nomativ', 'normativi', 'normaiv'],
    templates: ['şablonlar', 'blanklar', 'formlar', 'formalar', 'nümunələr', 'hazır sənədlər', 'boş formalar', 'ərizə nümunələri', 'müqavilə nümunələri',
      'şablon sənədlər', 'taslak', 'taslaklar', 'örnek', 'örnekler', 'form şablonları', 'templates', 'samples', 'blank forms', 'document templates',
      'шаблоны документов', 'бланки', 'образцы документов', 'sablonlar', 'shablonlar', 'sablonnar', 'şablonar', 'sablonar', 'shablonar', 'templatelar'],
    jobs: ['vəzifə təlimatları', 'vəzifə öhdəlikləri', 'vəzifə borcları', 'iş təsvirləri', 'işçi təlimatları', 'kadr təlimatları', 'vəzifələrin təsviri',
      'funksional öhdəliklər', 'görev tanımları', 'görev tanımı', 'iş tanımları', 'talimatlar', 'job descriptions', 'job roles', 'position descriptions',
      'duties', 'должностные', 'должностные обязанности', 'инструкции по должности', 'vezife telimatlari', 'vezife telimatlar', 'vazife talimatlari',
      'vəzifə tlimatları', 'vezife telmatlari', 'telimatlar', 'tlimatlar', 'talimatlar'],
    home: ['ana səhifə', 'başlanğıc səhifəsi', 'əsas menyu', 'baş menyu', 'bölmələr səhifəsi', 'əvvələ qayıt', 'ilk səhifə', 'anasayfa',
      'ana sayfa', 'başa qayıt', 'home screen', 'main screen', 'start', 'главное меню', 'на главную', 'esas sehife', 'ana sehife', 'bas sehife']
  },
  open: ['açın', 'açsan', 'açarsan', 'açarsınız', 'açmaq', 'açaq', 'açginən', 'açıver', 'aç görüm', 'aç bir', 'göstərin', 'göstər görüm', 'göstərərsən',
    'keçək', 'keçin', 'keç ora', 'gedək', 'get ora', 'apar məni', 'yönləndir', 'yönəlt', 'ora keç', 'ora get', 'bax ora', 'baxaq', 'gəl', 'qayıdaq',
    'aç', 'göster', 'geç', 'git', 'gir', 'girelim', 'açar mısın', 'gösterir misin', 'open up', 'go to', 'take me to', 'navigate to', 'bring up', 'pull up',
    'показать', 'открыть', 'перейти', 'зайти', 'ac', 'acin', 'acsana', 'acarsan', 'goster', 'gostr', 'kec', 'keç', 'kecin', 'aparin'],
  report: ['hesabatı', 'hesabatlar', 'cədvəli', 'cədvəl görünüşü', 'icmal', 'statistikası', 'rapor', 'raporlar', 'tablo', 'overview', 'summary table',
    'отчёты', 'сводка', 'hesabat', 'hesabatin', 'hesbat', 'hesabt', 'hesabad', 'xesabat', 'cedvel', 'cedvl'],
  verbs: {
    create: ['yarad', 'yaradaq', 'yaradın', 'yaratsın', 'yaradıb', 'düzəld', 'düzəldin', 'quraq', 'əlavə edin', 'əlavə elə', 'artırın', 'yenisini', 'yeni bir',
      'oluştur', 'yeni oluştur', 'ekle', 'aç yeni', 'create new', 'make a', 'add another', 'new one', 'сделай', 'создай новую', 'добавить', 'yarat', 'yaratt',
      'yarad', 'yaradd', 'yarati', 'duzelt', 'duzeld', 'elave et', 'elave ele'],
    delete: ['silin', 'silsin', 'silək', 'sil getsin', 'yığışdır', 'götür at', 'at getsin', 'pozun', 'kənarlaşdır', 'çıxart', 'aradan qaldır',
      'kaldır', 'sil git', 'delete it', 'remove it', 'get rid of', 'trash', 'убери', 'удалить', 'стереть', 'sill', 'sl', 'siil'],
    archive: ['arxivlə', 'arxivləşdir', 'arxivə göndər', 'arxivə at', 'arxivə köçür', 'arşivle', 'arşive', 'archive it', 'move to archive', 'заархивируй', 'arxive'],
    rename: ['adını dəyişdir', 'adını yenilə', 'adını belə et', 'adı olsun', 'adını qoy', 'yeni ad ver', 'adını düzəlt', 'yeniden adlandır', 'adını değiştir',
      'change the name', 'rename it', 'call it', 'переименовать', 'назови его', 'adini deyis', 'adini et', 'adlandir'],
    move: ['köçürün', 'köçürt', 'köçürək', 'daşıyın', 'apar qoy', 'yerini dəyiş', 'yerini dəyişdir', 'yerləşdirin', 'qoy ora', 'at ora', 'taşı', 'yerini değiştir',
      'move it', 'put it', 'drag', 'relocate', 'shift', 'перемести', 'переставь', 'перетащи', 'kocur', 'kocurt', 'kocurun', 'dasi', 'dasiyin'],
    open: ['açın', 'açıver', 'göstərin', 'baxım', 'baxaq', 'gir içinə', 'içinə bax', 'genişlət', 'aç bunu', 'aç görüm', 'expand', 'unfold', 'раскрой', 'ac', 'acin'],
    search: ['axtarın', 'axtar tap', 'tap görüm', 'axtarış et', 'süzgəc', 'süz', 'filtrlə', 'ara', 'bul', 'search for', 'look up', 'look for', 'find me',
      'найди мне', 'поищи', 'фильтр', 'axtar', 'axtr', 'axdar'],
    export: ['yüklə ver', 'endir ver', 'kompüterə yüklə', 'faylını ver', 'fayl kimi ver', 'kimi yüklə', 'olaraq yüklə', 'indir', 'dışa aktar', 'kaydet olarak',
      'download as', 'export as', 'save as file', 'скачать', 'экспортируй', 'выгрузить', 'yukle', 'yüklə', 'endir'],
    merge: ['birləşdirin', 'bir yerə yığ', 'bir diaqram et', 'cəm et', 'birleştir', 'combine them', 'join them', 'merge them', 'соедини их', 'birlesdir'],
    connect: ['ox çəkin', 'ox qoy', 'xətt çək', 'birləşdir', 'əlaqələndir', 'bağlantı qur', 'bağla', 'çek ok', 'bağlantı', 'draw arrow', 'connect', 'link up', 'соедини'],
    save: ['yadda saxlayın', 'yaddaşa yaz', 'saxlayaq', 'kaydet', 'save it', 'save changes', 'сохранить', 'yadda saxla', 'yadda sakla', 'saxla'],
    relayout: ['səliqəyə salın', 'səliqəli et', 'qaydaya sal', 'nizamla', 'düzənlə', 'yerləşməni düzəlt', 'düzgün yerləşdir', 'tidy up', 'clean up layout',
      'auto arrange', 'выровнять', 'seliqeye sal', 'seliqe'],
    logout: ['çıxış edin', 'hesabdan çıxın', 'sistemdən çıxın', 'çıxım', 'oturumu kapat', 'çıkış yap', 'sign me out', 'log me out', 'выйти из системы', 'cixis et'],
    restore: ['geri qaytarın', 'bərpa edin', 'arxivdən çıxart', 'arxivdən qaytar', 'geri yükle', 'restore it', 'bring back', 'вернуть', 'berpa et']
  },
  nouns: {
    group: ['qovluğu', 'qovluqlar', 'qruplar', 'qrupu', 'papkalar', 'bölmələr', 'kateqoriyalar', 'şöbə', 'şöbəsi', 'departament', 'klasör', 'klasörü', 'grup',
      'gruplar', 'folders', 'groups', 'папку', 'папки', 'группу', 'qovluq', 'qovlug', 'govluq', 'qovlq', 'qovulq'],
    diagram: ['diaqramı', 'diaqramlar', 'sxemi', 'prosesi', 'iş axını', 'iş axışını', 'xəritəni', 'şema', 'diyagram', 'süreç', 'diagrams', 'processes', 'chart',
      'схему', 'диаграмму', 'процесс', 'diaqram', 'diaqrm', 'diyaqram', 'dijaqram'],
    file: ['faylı', 'fayllar', 'sənədi', 'sənədlər', 'pdf-i', 'şablonu', 'təlimatı', 'dosya', 'belge', 'doküman', 'files', 'documents', 'документ', 'файлы'],
    lane: ['paneli', 'panellər', 'zolağı', 'sütunu', 'sütunlar', 'icraçını', 'rolu', 'iştirakçını', 'şerit', 'kulvar', 'lanes', 'swimlanes', 'columns', 'дорожку'],
    node: ['addımı', 'addımlar', 'qutunu', 'bloku', 'mərhələni', 'elementi', 'fiquru', 'adım', 'kutu', 'steps', 'boxes', 'blocks', 'шаг', 'блок', 'addim', 'adim'],
    edge: ['oxu', 'oxları', 'xətti', 'xətləri', 'əlaqəni', 'bağlantını', 'ok', 'oklar', 'bağlantı', 'arrows', 'lines', 'connections', 'стрелку', 'связь']
  },
  statuses: {
    process: {
      done: ['təsdiq', 'təsdiqlə', 'təsdiqlənib', 'təsdiqlənsin', 'onaylandı', 'onaylı', 'qəbul olundu', 'approve', 'approved it', 'утвердить', 'tesdiq', 'tesdiqlenmis'],
      notdone: ['müzakirəyə', 'müzakirəyə göndər', 'müzakirədə olsun', 'baxılır', 'görüşülür', 'tartışmada', 'review it', 'на обсуждении', 'muzakire'],
      prep: ['hazırlanır', 'hazırlıqda', 'hazırlanmaqdadır', 'işlənir', 'hazırlık', 'in progress prep', 'готовится', 'hazirliq'],
      progress: ['planda', 'plana sal', 'planlaşdır', 'planlanır', 'planlanmış', 'planlı', 'planned', 'в плане', 'planlasdirilir'],
      cancelled: ['ləğv', 'ləğv olunsun', 'iptal', 'iptal edildi', 'cancel', 'cancelled it', 'отменить', 'legv']
    },
    doc: {
      sign: ['imzaya', 'imzaya göndər', 'imzalanmaqdadır', 'imzada', 'imzalanır', 'imza bekliyor', 'for signature', 'на подписи', 'imzada'],
      renew: ['yenilənməli', 'yenilənəcək', 'köhnəlib', 'güncellenecek', 'to be updated', 'outdated', 'устарел', 'yenilecek'],
      done: ['təsdiq', 'təsdiqlənib', 'onaylandı', 'approved', 'утвержден', 'tesdiq edildi']
    },
    jobs: {
      exists: ['hazırdır', 'mövcud', 'mevcut', 'exists', 'ready'],
      missing: ['hazır deyil', 'mövcud deyil', 'eksik', 'missing', 'not ready']
    }
  },
  filler: ['zəhmət', 'zəhmət olmasa', 'xahiş edirəm', 'mümkünsə', 'olarsa', 'əgər olarsa', 'tez', 'tez-tez', 'dərhal', 'bir', 'birdənə', 'görüm', 'bircə', 'ancaq',
    'yalnız', 'sadəcə', 'lütfen', 'rica etsem', 'hemen', 'şimdi', 'please', 'kindly', 'quickly', 'just', 'now', 'пожалуйста', 'быстро', 'сейчас', 'ну', 'ага',
    'hə', 'bəli', 'okay', 'oldu', 'tamam', 'buyur', 'qardaş', 'dostum', 'canım', 'bro', 'olan', 'olanı', 'olanlar', 'olanları',
    'mısın', 'misin', 'musun', 'müsün', 'mısınız', 'misiniz', 'misən', 'mısan', 'görüm', 'görək', 'bakalım']
};
for (const [k, list] of Object.entries(MORE.sections)) SECTIONS[k].push(...list);
OPEN.push(...MORE.open);
REPORT.push(...MORE.report);
FILLER.push(...MORE.filler);
for (const [k, list] of Object.entries(MORE.verbs)) (ACT.verbs[k] ||= []).push(...list);
for (const [k, list] of Object.entries(MORE.nouns)) (ACT.nouns[k] ||= []).push(...list);
for (const [set, o] of Object.entries(MORE.statuses)) for (const [k, list] of Object.entries(o)) (ACT.statuses[set][k] ||= []).push(...list);
