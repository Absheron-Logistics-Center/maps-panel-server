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
  { id: 'close', say: ['paneli bağla', 'gemini bağla', 'bağla', 'çıx', 'close', 'close panel', 'закрой', 'baqla', 'bagla'],
    reply: 'Bağlanır.' }
];
