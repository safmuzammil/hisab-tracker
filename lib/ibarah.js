// Ibarah trainer data and helpers. No network, no Firebase: everything here works offline.
// Passages come from Fath al-Mu'in and Kanz al-Raghibin (OpenITI texts, printed page numbers). The books' digital
// text has no harakat, so the vowelling, glosses and i'rab below were prepared for Hisab and then checked:
// test/ibarah.test.mjs checks that every ending agrees with its stated i'rab, and scripts/ibarah-verify.py checks each
// passage against the book text and each word against an Arabic morphological dictionary.
//
// One word per line:  vowelled word | meaning | role[:case] | extra note
// The unvowelled text shown first is made from the vowelled one, so the two can never disagree.

const MARKS = /[\u064B-\u0652\u0670]/g;
export const bare = s => String(s).replace(MARKS, '');

// role: [Arabic name, English name, case]. Case: n raf', a nasb, g jarr, j jazm, b fixed (mabni), - none.
export const ROLES = {
    mub: ['مبتدأ', 'mubtada (subject)', 'n'],
    khb: ['خبر', 'khabar (predicate)', 'n'],
    fa: ['فاعل', "fa'il (doer)", 'n'],
    nf: ['نائب فاعل', "na'ib fa'il (subject of a passive verb)", 'n'],
    mf: ['مفعول به', "maf'ul bihi (object)", 'a'],
    mt: ['مفعول مطلق', "maf'ul mutlaq", 'a'],
    zf: ['ظرف', 'zarf (time or place)', 'a'],
    hl: ['حال', 'hal', 'a'],
    tm: ['تمييز', 'tamyiz', 'a'],
    ina: ['اسم إنّ', 'ism of inna', 'a'],
    lan: ['اسم لا النافية للجنس', 'ism of la that negates the whole kind', 'b'],
    khk: ['خبر كان', 'khabar of kana', 'a'],
    mus: ['مستثنى', 'mustathna (exception)', 'a'],
    jr: ['مجرور بحرف الجر', 'majrur after a preposition', 'g'],
    md: ['مضاف إليه', 'mudaf ilayh', 'g'],
    sf: ['صفة', "sifa, follows its noun", ''],
    at: ['معطوف', "ma'tuf, follows the word it is joined to", ''],
    tf: ['تفسير', 'explains the word before "ay", same case', ''],
    vp: ['فعل ماض', 'past verb', 'b'],
    vpp: ['فعل ماض مبني للمجهول', 'past verb, passive', 'b'],
    vi: ['فعل مضارع مرفوع', "mudari' verb, raf'", 'n'],
    vip: ['فعل مضارع مرفوع مبني للمجهول', "mudari' verb, passive, raf'", 'n'],
    vs: ['فعل مضارع منصوب', "mudari' verb, nasb", 'a'],
    vsp: ['فعل مضارع منصوب مبني للمجهول', "mudari' verb, passive, nasb", 'a'],
    vj: ['فعل مضارع مجزوم', "mudari' verb, jazm", 'j'],
    pr: ['حرف جر', 'preposition', '-'],
    pp: ['جار ومجرور', 'preposition with its pronoun', '-'],
    pt: ['حرف', 'particle', '-'],
    pn: ['ضمير', 'pronoun, fixed', '-'],
    nm: ['اسم مبني', 'fixed noun', '-'],
};
export const CASES = { n: ['مرفوع', "raf'"], a: ['منصوب', 'nasb'], g: ['مجرور', 'jarr'], j: ['مجزوم', 'jazm'], b: ['مبني', 'fixed ending'] };

const SAW = `-صَلَّى|may He bless|vp
اللَّهُ|Allah|fa
عَلَيْهِ|him|pp
وَسَلَّمَ-|and give peace|vp`;

const RAW = [
{ id: 'f-salah', level: 1, book: 'fath-muin', vol: 1, page: 36, title: 'What salah is', topic: 'Salah',
meaning: 'In the Shariah it is particular words and actions, opened with takbir and closed with taslim. It was named so because it contains salah in the linguistic sense, which is supplication (dua).',
notes: ['هي is the mubtada and أقوال is its khabar. وأفعال is joined to it, so both take dammatayn.', 'مخصوصة, مفتتحة and مختتمة all describe أقوال وأفعال. A plural of things is described with a feminine singular, and the adjective copies the raf\'.', 'مفتتَحة and مختتَمة are ism maf\'ul: opened, closed. Read the letter before the last with fatha.'],
w: `هِيَ|it|pn|Mubtada, in the place of raf'
شَرْعًا:|in the Shariah|tm|Also explained as a zarf, "in the usage of"
أَقْوَالٌ|words|khb
وَأَفْعَالٌ|and actions|at:n
مَخْصُوصَةٌ|particular|sf:n
مُفْتَتَحَةٌ|opened|sf:n
بِالتَّكْبِيرِ|with takbir|jr
مُخْتَتَمَةٌ|closed|sf:n
بِالتَّسْلِيمِ،|with taslim|jr
وَسُمِّيَتْ|and it was named|vpp|The na'ib fa'il is a hidden هي
بِذَلِكَ|that|pp
لِاشْتِمَالِهَا|because it contains|jr
عَلَى|(contains)|pr
الصَّلَاةِ|salah|jr
لُغَةً|in the language|tm
وَهِيَ|and that is|pn|Mubtada
الدُّعَاءُ.|supplication|khb` },

{ id: 'f-zakah', level: 1, book: 'fath-muin', vol: 1, page: 230, title: 'What zakat is', topic: 'Zakat',
meaning: 'In the language it is purifying and growth. In the Shariah it is a name for what is given out on behalf of wealth or a body, in the way that will be explained. Zakat on wealth was made obligatory in the second year after the Hijra, after zakat al-fitr.',
notes: ['The frame هو لغةً … وشرعًا … opens most chapters. لغةً and شرعًا are mansub, and the word after each one is a marfu\' khabar.', 'يُخرَج is passive. I\'anat al-Talibin explains it as "the amount given out".', 'الآتي ends in a ya, so its kasra is not pronounced (kasra muqaddara).'],
w: `هِيَ|it|pn|Mubtada
لُغَةً:|in the language|tm|I'anat al-Talibin allows tamyiz or zarf
التَّطْهِيرُ|purifying|khb
وَالنَّمَاءُ،|and growth|at:n
وَشَرْعًا:|and in the Shariah|tm
اسْمٌ|a name|khb
لِمَا|for what|pp|ما is a relative noun, majrur in place
يُخْرَجُ|is given out|vip
عَنْ|for|pr
مَالٍ|wealth|jr
أَوْ|or|pt
بَدَنٍ|a body|at:g
عَلَى|in|pr
الْوَجْهِ|the way|jr
الْآتِي.|that is coming|sf:g|The kasra is estimated on the ya
وَفُرِضَتْ|and was made obligatory|vpp
زَكَاةُ|zakat|nf
الْمَالِ|on wealth|md
فِي|in|pr
السَّنَةِ|the year|jr
الثَّانِيَةِ|second|sf:g
مِنَ|after|pr|Its nun takes fatha before ال
الْهِجْرَةِ|the Hijra|jr
بَعْدَ|after|zf
صَدَقَةِ|the charity|md
الْفِطْرِ.|of fitr|md` },

{ id: 'f-sawm', level: 1, book: 'fath-muin', vol: 1, page: 259, title: 'What fasting is', topic: 'Fasting',
meaning: 'In the language it is holding back. In the Shariah it is holding back from what breaks the fast, with its conditions that are coming. It was made obligatory in Sha\'ban in the second year after the Hijra. It is one of the things special to us, and it is necessarily known to be part of the religion.',
notes: ['شعبان does not take tanwin or kasra (mamnu\' min al-sarf), so after في it takes fatha.', 'خصائص is also of that kind, but here it is mudaf, so it takes a normal kasra: خصائصِنا.', 'الآتيةِ describes شروطِ. The pronoun ه makes شروط definite, so its adjective takes ال.'],
w: `وَهُوَ|and it is|pn|Mubtada
لُغَةً:|in the language|tm
الْإِمْسَاكُ،|holding back|khb
وَشَرْعًا:|and in the Shariah|tm
إِمْسَاكٌ|a holding back|khb
عَنْ|from|pr
مُفْطِرٍ|something that breaks the fast|jr
بِشُرُوطِهِ|with its conditions|jr
الْآتِيَةِ.|that are coming|sf:g
وَفُرِضَ|and it was made obligatory|vpp|The na'ib fa'il is a hidden هو
فِي|in|pr
شَعْبَانَ|Sha'ban|jr|Takes fatha in place of kasra: mamnu' min al-sarf
فِي|in|pr
السَّنَةِ|the year|jr
الثَّانِيَةِ|second|sf:g
مِنَ|after|pr
الْهِجْرَةِ،|the Hijra|jr
وَهُوَ|and it is|pn|Mubtada
مِنْ|among|pr
خَصَائِصِنَا|the things special to us|jr|Takes kasra because it is mudaf
وَمِنَ|and among|pr
الْمَعْلُومِ|what is known|jr
مِنَ|from|pr
الدِّينِ|the religion|jr
بِالضَّرُورَةِ.|necessarily|jr` },

{ id: 'f-bay', level: 1, book: 'fath-muin', vol: 1, page: 316, title: 'What a sale is', topic: 'Sale',
meaning: 'In the language it is exchanging one thing for another. In the Shariah it is exchanging wealth for wealth in a particular way. Its basis, before consensus, is verses such as His words, exalted is He: "and Allah has permitted sale."',
notes: ['مقابلةُ is mudaf, so it loses its tanwin, and the word after it is majrur.', 'والأصلُ is the mubtada, and its khabar آياتٌ comes late, after فيه قبل الإجماع.', 'In the verse اللهُ is the doer and البيعَ is the object (al-Baqarah 275).'],
w: `هُوَ|it|pn|Mubtada
لُغَةً:|in the language|tm|I'anat al-Talibin: tamyiz, or a zarf, on this very line
مُقَابَلَةُ|exchanging|khb
شَيْءٍ|a thing|md
بِشَيْءٍ.|for a thing|jr
وَشَرْعًا:|and in the Shariah|tm
مُقَابَلَةُ|exchanging|khb
مَالٍ|wealth|md
بِمَالٍ|for wealth|jr
عَلَى|in|pr
وَجْهٍ|a way|jr
مَخْصُوصٍ.|particular|sf:g
وَالْأَصْلُ|and the basis|mub
فِيهِ|for it|pp
قَبْلَ|before|zf
الْإِجْمَاعِ|consensus|md
آيَاتٌ|(is) verses|khb
كَقَوْلِهِ|such as His words|jr
تَعَالَى:|exalted is He|vp|The fatha is estimated on the alif
{وَأَحَلَّ|and has permitted|vp
اللَّهُ|Allah|fa
الْبَيْعَ}|sale|mf` },

{ id: 'f-fiqh', level: 1, book: 'fath-muin', vol: 1, page: 34, title: 'What fiqh is', topic: 'Introduction',
meaning: 'In the language it is understanding. As a term it is knowledge of the practical rulings of the Shariah, gained from their detailed proofs. It is drawn from the Book, the Sunna, consensus and analogy. Its benefit is carrying out the commands of Allah, exalted is He, and avoiding what He forbade.',
notes: ['The trap is المكتسبُ. The three words before it are majrur, but it describes العلمُ, not الأحكام, so it takes damma. I\'anat al-Talibin says this word leaves out Allah\'s knowledge, so it is the knowledge that is gained.', 'الشرعيةِ and العمليةِ do describe الأحكامِ, so they take kasra.', 'أوامرِ takes kasra because it is mudaf. نواهيهِ ends in a ya, so its kasra is estimated.'],
w: `هُوَ|it|pn|Mubtada
لُغَةً:|in the language|tm
الْفَهْمُ.|understanding|khb
وَاصْطِلَاحًا:|and as a term|tm
الْعِلْمُ|knowledge|khb
بِالْأَحْكَامِ|of the rulings|jr
الشَّرْعِيَّةِ|of the Shariah|sf:g
الْعَمَلِيَّةِ|practical|sf:g
الْمُكْتَسَبُ|gained|sf:n|Describes العلمُ, not الأحكام
مِنْ|from|pr
أَدِلَّتِهَا|their proofs|jr
التَّفْصِيلِيَّةِ.|detailed|sf:g
وَاسْتِمْدَادُهُ|and its source|mub
مِنَ|(is) from|pr
الْكِتَابِ|the Book|jr
وَالسُّنَّةِ|and the Sunna|at:g
وَالْإِجْمَاعِ|and consensus|at:g
وَالْقِيَاسِ.|and analogy|at:g
وَفَائِدَتُهُ:|and its benefit|mub
امْتِثَالُ|(is) carrying out|khb
أَوَامِرِ|the commands|md
اللَّهِ|of Allah|md
تَعَالَى|exalted is He|vp|The fatha is estimated on the alif
وَاجْتِنَابُ|and avoiding|at:n
نَوَاهِيهِ.|His prohibitions|md|The kasra is estimated on the ya` },

{ id: 'k-tayammum', level: 1, book: 'kanz-raghibin', vol: 1, page: 88, title: 'Tayammum: what it is and who does it', topic: 'Purification',
meaning: 'It is bringing earth to the face and the hands, with conditions, as is understood from what will come. (The person in minor impurity and the person in janaba make tayammum), and like them are the menstruating woman and the woman in postnatal bleeding, (for certain reasons. One of them is lack of water.)',
notes: ['The words in brackets are Nawawi\'s Minhaj. The rest is Mahalli\'s commentary, written so that the two read as one sentence.', 'المحدِث has kasra on the dal: the person who is in hadath.', 'اليدين is dual, so its jarr is shown by the ya, and the nun takes kasra: الْيَدَيْنِ.'],
w: `هُوَ|it|pn|Mubtada
إِيصَالُ|bringing|khb
التُّرَابِ|earth|md
إِلَى|to|pr
الْوَجْهِ|the face|jr
وَالْيَدَيْنِ|and the two hands|at:g|Jarr with ya, because it is dual
بِشُرُوطٍ|with conditions|jr
كَمَا|as|pp
يُؤْخَذُ|is understood|vip
مِمَّا|from what|pp|مِن + ما
سَيَأْتِي.|will come|vi|The damma is estimated on the ya
(يَتَيَمَّمُ|makes tayammum|vi
الْمُحْدِثُ|the one in minor impurity|fa
وَالْجُنُبُ)|and the one in janaba|at:n
وَمِثْلُهُمَا|and like them|khb|Khabar placed first. It can also be read as the mubtada
الْحَائِضُ|the menstruating woman|mub|Mubtada placed late
وَالنُّفَسَاءُ|and the woman in postnatal bleeding|at:n
(لِأَسْبَابٍ|for reasons|jr
أَحَدُهَا|one of them|mub
فَقْدُ|(is) lack|khb
الْمَاءِ)|of water|md` },

{ id: 'k-hadath', level: 1, book: 'kanz-raghibin', vol: 1, page: 33, title: 'What causes hadath', topic: 'Purification',
meaning: 'Chapter: the causes of hadath, meaning what is intended when the word is used without qualification, which is the minor one. They are also called the things that break wudu. (They are four. The first is something coming out of his front), that is, of the one who has wudu, (or his back.)',
notes: ['أيْ explains the word before it, and what follows it takes the same case. المرادِ explains الحدثِ, so it is majrur.', 'المتوضئِ explains the pronoun ه in قُبُلِهِ, which is in the place of jarr.', 'يُعبَّر is passive: "it is expressed". There is no named doer, and عنها stands in for it.'],
w: `بَابُ|chapter|khb|Khabar of a hidden mubtada: "this is the chapter of"
أَسْبَابِ|the causes|md
الْحَدَثِ|of hadath|md
أَيِ|meaning|pt|Kasra on the ya to join it to ال
الْمُرَادِ|what is intended|tf:g
عِنْدَ|when|zf
الْإِطْلَاقِ|used without qualification|md
وَهُوَ|and it is|pn|Mubtada
الْأَصْغَرُ|the minor one|khb
وَيُعَبَّرُ|and it is expressed|vip
عَنْهَا|about them|pp
بِنَوَاقِضِ|as the breakers|jr|Takes kasra because it is mudaf
الْوُضُوءِ|of wudu|md
(هِيَ|they|pn|Mubtada
أَرْبَعَةٌ:|(are) four|khb
أَحَدُهَا:|the first of them|mub
خُرُوجُ|(is) the coming out|khb
شَيْءٍ|of something|md
مِنْ|from|pr
قُبُلِهِ)|his front|jr
أَيِ|meaning|pt
الْمُتَوَضِّئِ|of the one who has wudu|tf:g
(أَوْ|or|pt
دُبُرِهِ)|his back|at:g` },

{ id: 'k-itikaf', level: 1, book: 'kanz-raghibin', vol: 2, page: 96, title: "When i'tikaf is recommended", topic: "I'tikaf",
meaning: "(It is recommended at every time), and it becomes obligatory by a vow. (And) it is (in the last ten of Ramadan better) than it is at other times, because he, Allah bless him and give him peace, was constant in i'tikaf in them.",
notes: ['كلَّ is mansub as a zarf because it is mudaf to a word of time.', 'أفضلُ is the khabar of هو and takes one damma, never tanwin. In the same way رمضانَ takes fatha for its jarr.', 'The words between هو and أفضل say when. Find the khabar before you decide the ending.'],
w: `(هُوَ|it|pn|Mubtada
مُسْتَحَبٌّ|(is) recommended|khb
كُلَّ|at every|zf
وَقْتٍ)|time|md
وَيَجِبُ|and it becomes obligatory|vi
بِالنَّذْرِ|by a vow|jr
(وَ)|and|pt
هُوَ|it|pn|Mubtada
(فِي|in|pr
الْعَشْرِ|the ten|jr
الْأَوَاخِرِ|last|sf:g
مِنْ|of|pr
رَمَضَانَ|Ramadan|jr|Takes fatha in place of kasra: mamnu' min al-sarf
أَفْضَلُ)|(is) better|khb|No tanwin: mamnu' min al-sarf
مِنْهُ|than it|pp
فِي|in|pr
غَيْرِهِ|other than it|jr
لِمُوَاظَبَتِهِ|because he was constant|jr
${SAW}
عَلَى|in|pr
الِاعْتِكَافِ|i'tikaf|jr
فِيهِ|in it|pp` },

{ id: 'k-hajj', level: 2, book: 'kanz-raghibin', vol: 2, page: 107, title: 'How often Hajj is obligatory', topic: 'Hajj',
meaning: 'It is not obligatory by the original law, in a lifetime, except once. More than that becomes obligatory for an outside reason, such as a vow or a make-up. (And likewise umra) is a duty, (in the stronger view), like Hajj.',
notes: ['مرةً stands in for a maf\'ul mutlaq: "except one time". واحدةً is its adjective.', 'In وكذا العمرةُ, the phrase كذا is a khabar placed first and العمرةُ is the mubtada. Mahalli adds فرضٌ to spell out the ruling.', 'عارضٍ is an ism fa\'il: something that comes up from outside.'],
w: `وَلَا|and not|pt
يَجِبُ|is it obligatory|vi|This لا only negates, so the verb stays marfu'
بِأَصْلِ|by the origin|jr
الشَّرْعِ|of the law|md
فِي|in|pr
الْعُمْرِ|a lifetime|jr
إِلَّا|except|pt
مَرَّةً|once|mt|Stands in for the maf'ul mutlaq
وَاحِدَةً،|one|sf:a
وَتَجِبُ|and becomes obligatory|vi
الزِّيَادَةُ|the extra|fa
عَلَيْهَا|over it|pp
بِعَارِضٍ|for an outside reason|jr
كَالنَّذْرِ|such as a vow|jr
وَالْقَضَاءِ،|and a make-up|at:g
(وَكَذَا|and likewise|pp|Khabar placed first, in Nawawi's own words
الْعُمْرَةُ)|umra|mub
فَرْضٌ|(is) a duty|khb|Mahalli's added word, now the khabar of العمرةُ
(فِي|in|pr
الْأَظْهَرِ)|the stronger view|jr
كَالْحَجِّ|like Hajj|jr` },

{ id: 'k-eid', level: 2, book: 'kanz-raghibin', vol: 1, page: 353, title: 'The time of the Eid prayer', topic: 'Eid',
meaning: 'The one praying alone does not give a khutba, and the imam of travellers does. (Its time is between the rising of the sun and its passing the zenith, and it is sunna to delay it until) the sun (rises by about a spear\'s length), as the Messenger of Allah did it.',
notes: ['The lam in لِترتفعَ is the lam of purpose, so the verb is mansub.', 'Nawawi\'s Minhaj leaves the subject of ترتفع unsaid. Mahalli supplies it: الشمسُ, as the doer.', 'بينَ is the khabar\'s place: "its time is between …". It is mansub as a zarf, and both words after it are majrur.'],
w: `وَلَا|and not|pt
يَخْطُبُ|gives a khutba|vi
الْمُنْفَرِدُ|the one praying alone|fa
وَيَخْطُبُ|and gives a khutba|vi
إِمَامُ|the imam|fa
الْمُسَافِرِينَ.|of the travellers|md|Jarr with ya: sound masculine plural
(وَوَقْتُهَا|and its time|mub
بَيْنَ|(is) between|zf
طُلُوعِ|the rising|md
الشَّمْسِ|of the sun|md
وَزَوَالِهَا|and its passing the zenith|at:g
وَيُسَنُّ|and it is sunna|vip
تَأْخِيرُهَا|to delay it|nf
لِتَرْتَفِعَ)|so that it rises|vs|Mansub after the lam of purpose
الشَّمْسُ|the sun|fa
(كَرُمْحٍ)|by about a spear|jr
كَمَا|as|pp
فَعَلَهَا|did it|vp
رَسُولُ|the Messenger|fa
اللَّهِ|of Allah|md` },

{ id: 'k-udhiya', level: 2, book: 'kanz-raghibin', vol: 4, page: 250, title: 'Before the udhiya', topic: 'Udhiya',
meaning: '(It is sunna for one who intends it not to remove his hair or nails in the ten days of Dhu al-Hijja until he makes the sacrifice, and to slaughter it), meaning the udhiya animal, (himself).',
notes: ['Three verbs are mansub: يزيلَ and يذبحَ after أن, and يضحيَ after حتى. The fatha shows on the ya of يضحيَ.', 'أن لا يزيل stands as one noun, "not removing", and is the na\'ib fa\'il of يُسَنّ.', 'After أي, الأضحيةَ is mansub because it explains the ها in يذبحها, which is the object. Mahalli gives the reading of the word: damma on the hamza and shadda on the ya.'],
w: `(وَيُسَنُّ|and it is sunna|vip
لِمُرِيدِهَا|for one who intends it|jr
أَنْ|that|pt
لَا|not|pt
يُزِيلَ|he remove|vs
شَعْرَهُ|his hair|mf|شَعَرَهُ is also correct
وَلَا|nor|pt
ظُفْرَهُ|his nails|at:a|ظُفُرَهُ is also correct
فِي|in|pr
عَشْرِ|the ten|jr
ذِي|of (the month of)|md|Jarr with ya: one of the five nouns
الْحِجَّةِ|al-Hijja|md
حَتَّى|until|pt
يُضَحِّيَ|he sacrifices|vs
وَأَنْ|and that|pt
يَذْبَحَهَا)|he slaughter it|vs
أَيِ|meaning|pt
الْأُضْحِيَّةَ|the udhiya|tf:a
(بِنَفْسِهِ|himself|jr` },

{ id: 'k-wadia', level: 2, book: 'kanz-raghibin', vol: 3, page: 181, title: 'Accepting something for safekeeping', topic: 'Deposits',
meaning: "It is the item placed with a person for him to keep safe. He is called muda', with fatha on the dal, and the one who placed it is called mudi', with kasra on it. (Whoever is unable to keep it safe, it is haram for him to accept it), meaning to take it. (And whoever is able) to keep it safe (but does not trust his own reliability) with it, (it is disliked for him) to accept it.",
notes: ['مُودَع and مُودِع look the same without harakat. The author himself spells out the vowels: the keeper has fatha, the owner has kasra.', 'مَن here is a condition: "whoever". Its answer is حَرُمَ, and in the second sentence كُرِهَ.', 'حَرُمَ is an active verb with قبولُها as its doer. كُرِهَ is passive with قبولُها as its na\'ib fa\'il. Both make it marfu\'.'],
w: `هِيَ|it|pn|Mubtada
الْعَيْنُ|(is) the item|khb
الَّتِي|which|nm|Describes العين
تُوضَعُ|is placed|vip
عِنْدَ|with|zf
شَخْصٍ|a person|md
لِيَحْفَظَهَا|for him to keep safe|vs|Mansub after the lam of purpose
يُسَمَّى|he is called|vip|The damma is estimated on the alif
مُودَعًا|muda' (keeper)|mf|Second object of يسمى
بِفَتْحِ|with fatha|jr
الدَّالِ|on the dal|md
وَالْوَاضِعُ|and the one who places it|at:n|Joined to the hidden subject of يسمى
مُودِعًا|mudi' (depositor)|at:a
بِكَسْرِهَا|with kasra on it|jr
(مَنْ|whoever|nm|Conditional noun, mubtada
عَجَزَ|is unable|vp
عَنْ|to|pr
حِفْظِهَا|keep it safe|jr
حَرُمَ|it is haram|vp
عَلَيْهِ|for him|pp
قَبُولُهَا)|to accept it|fa
أَيْ|meaning|pt
أَخْذُهَا|to take it|tf:n
(وَمَنْ|and whoever|nm|Conditional noun, mubtada
قَدَرَ)|is able|vp
عَلَى|to|pr
حِفْظِهَا|keep it safe|jr
(وَلَمْ|and does not|pt
يَثِقْ|trust|vj
بِأَمَانَتِهِ)|his own reliability|jr
فِيهَا|with it|pp
(كُرِهَ|it is disliked|vpp
لَهُ)|for him|pp
قَبُولُهَا|to accept it|nf` },

{ id: 'k-ijara', level: 2, book: 'kanz-raghibin', vol: 3, page: 68, title: 'What a lease is', topic: 'Leasing',
meaning: 'It is giving ownership of a benefit in return for something, with conditions that are coming. So it must have two contracting parties and a wording. (Their condition), meaning the lessor and the lessee, (is like a seller and a buyer), meaning like the condition for those two: sound judgement and not being forced, as came earlier under sale.',
notes: ['In لا بُدَّ the noun is fixed on fatha, because this لا negates the whole kind.', 'عاقدَين is dual (fatha before the ya, kasra on the nun). Read it as "two parties", not عاقدِين.', 'المؤجرِ explains the pronoun هما in شرطُهما, so it is majrur. مُشترٍ has lost its ya, and its tanwin sits on the ra.'],
w: `هِيَ|it|pn|Mubtada
تَمْلِيكُ|(is) giving ownership|khb
مَنْفَعَةٍ|of a benefit|md
بِعِوَضٍ|in return for something|jr
بِشُرُوطٍ|with conditions|jr
تَأْتِي|that are coming|vi|The damma is estimated on the ya
فَلَا|so there is no|pt
بُدَّ|escape|lan
فِيهَا|in it|pp
مِنْ|from|pr
عَاقِدَيْنِ|two contracting parties|jr|Jarr with ya, because it is dual
وَصِيغَةٍ.|and a wording|at:g
(شَرْطُهُمَا)|their condition|mub
أَيِ|meaning|pt
الْمُؤْجِرِ|the lessor|tf:g|From آجَرَ. الْمُؤَجِّر is also heard
وَالْمُسْتَأْجِرِ|and the lessee|at:g
(كَبَائِعٍ|(is) like a seller|jr
وَمُشْتَرٍ)|and a buyer|at:g|The kasra is estimated on the dropped ya
أَيْ|meaning|pt
كَشَرْطِهِمَا|like their condition|jr
مِنَ|of|pr
الرُّشْدِ|sound judgement|jr
وَعَدَمِ|and the absence|at:g
الْإِكْرَاهِ|of force|md
كَمَا|as|pp
تَقَدَّمَ|came earlier|vp
فِي|in|pr
الْبَيْعِ.|(the chapter of) sale|jr` },

{ id: 'f-qard', level: 2, book: 'fath-muin', vol: 1, page: 340, title: 'Lending is sunna', topic: 'Loans',
meaning: 'Lending, which is giving ownership of a thing on the basis that its like is returned, is sunna, because it contains help in removing a hardship. So it is one of the stressed sunnas, because of the well-known hadiths.',
notes: ['الإقراضُ is the mubtada, and its khabar سنةٌ comes only after a long aside: وهو تمليك شيء على أن يُرَدَّ مثلُه.', 'إعانةً is the ism of أنّ, placed late. فيه is its khabar, placed first. It is easy to read it wrongly with damma.', 'يُرَدَّ مثلُه is read here as a passive. يَرُدَّ مثلَه, "that he return its like", is also sound.'],
w: `الْإِقْرَاضُ|lending|mub
وَهُوَ|which is|pn|Mubtada of the aside
تَمْلِيكُ|giving ownership|khb
شَيْءٍ|of a thing|md
عَلَى|on the basis|pr
أَنْ|that|pt
يُرَدَّ|is returned|vsp|يَرُدَّ مِثْلَهُ is also sound
مِثْلُهُ|its like|nf
سُنَّةٌ|(is) sunna|khb|Khabar of الإقراض
لِأَنَّ|because|pt
فِيهِ|in it|pp|Khabar of أنّ, placed first
إِعَانَةً|(is) help|ina
عَلَى|in|pr
كَشْفِ|removing|jr
كُرْبَةٍ،|a hardship|md
فَهُوَ|so it|pn|Mubtada
مِنَ|(is) among|pr
السُّنَنِ|the sunnas|jr
الْأَكِيدَةِ|stressed|sf:g
لِلْأَحَادِيثِ|because of the hadiths|jr
الشَّهِيرَةِ.|well known|sf:g` },

{ id: 'f-tahajjud', level: 2, book: 'fath-muin', vol: 1, page: 168, title: 'Keeping up tahajjud', topic: 'Night prayer',
meaning: 'For one who is used to it, leaving it without need is disliked. It is stressed that he should not fail to pray in the night after sleep, even two rakats, because of the greatness of its merit. There is no limit to the number of its rakats, and it is said that its limit is twelve.',
notes: ['ولو ركعتينِ is mansub: the full meaning is "even if it were two rakats", with كان left out.', 'لا حدَّ is fixed on fatha, like لا بدَّ.', 'ثنتا is marfu\' with alif because it is treated as a dual. عشرةَ stays fixed on fatha.'],
w: `وَكُرِهَ|and it is disliked|vpp
لِمُعْتَادِهِ|for one used to it|jr
تَرْكُهُ|leaving it|nf
بِلَا|without|pt
ضَرُورَةٍ،|need|jr
وَيَتَأَكَّدُ|and it is stressed|vi
أَنْ|that|pt
لَا|not|pt
يُخِلَّ|he fail in|vs
بِصَلَاةٍ|a prayer|jr
فِي|in|pr
اللَّيْلِ|the night|jr
بَعْدَ|after|zf
النَّوْمِ|sleep|md
وَلَوْ|even if|pt
رَكْعَتَيْنِ|two rakats|khk|Khabar of a dropped كان. Nasb with ya: dual
لِعِظَمِ|because of the greatness|jr
فَضْلِ|of the merit|md
ذَلِكَ.|of that|nm|In the place of jarr
وَلَا|and there is no|pt
حَدَّ|limit|lan
لِعَدَدِ|to the number|jr
رَكَعَاتِهِ،|of its rakats|md
وَقِيلَ:|and it is said|vpp
حَدُّهَا|its limit|mub
ثِنْتَا|(is) two|khb|Raf' with alif, like a dual
عَشْرَةَ.|and ten (twelve)|nm|Fixed on fatha` },

{ id: 'f-suhur', level: 2, book: 'fath-muin', vol: 1, page: 273, title: 'Suhur', topic: 'Fasting',
meaning: 'It is sunna for one fasting Ramadan or another fast to take suhur, to delay it as long as he does not fall into doubt, and for it to be on dates, because of a report about it. It is achieved even with a mouthful of water, and its time begins at the middle of the night.',
notes: ['تسحرٌ, وتأخيرُه and وكونُه are all marfu\': three things that are the na\'ib fa\'il of سُنَّ.', 'ما in ما لم يقع is the ما of duration: "for as long as he does not fall".', 'I\'anat al-Talibin gives the reading جُرعة with damma on the jim.'],
w: `وَسُنَّ|and it is sunna|vpp
لِصَائِمِ|for one fasting|jr
رَمَضَانَ|Ramadan|md|Takes fatha in place of kasra: mamnu' min al-sarf
وَغَيْرِهِ|or another|at:g
تَسَحُّرٌ،|to take suhur|nf
وَتَأْخِيرُهُ|and to delay it|at:n
مَا|as long as|pt
لَمْ|not|pt
يَقَعْ|he falls|vj
فِي|into|pr
شَكٍّ،|doubt|jr
وَكَوْنُهُ|and for it to be|at:n
عَلَى|on|pr
تَمْرٍ|dates|jr
لِخَبَرٍ|because of a report|jr
فِيهِ،|about it|pp
وَيَحْصُلُ|and it is achieved|vi
وَلَوْ|even if|pt
بِجُرْعَةِ|with a mouthful|jr
مَاءٍ،|of water|md
وَيَدْخُلُ|and begins|vi
وَقْتُهُ|its time|fa
بِنِصْفِ|at the middle|jr
اللَّيْلِ.|of the night|md` },

{ id: 'f-waqf', level: 3, book: 'fath-muin', vol: 1, page: 400, title: 'What a waqf is', topic: 'Waqf',
meaning: 'In the language it is holding. In the Shariah it is holding wealth that can be benefited from while the item itself remains, by cutting off dealing in the item itself, for a permitted use.',
notes: ['The sentence يمكن الانتفاع به describes مالٍ. A sentence after an indefinite noun is its adjective.', 'بقطع and على مصرف both go back to حبسُ, not to the words just before them. I\'anat al-Talibin says so.', 'The chain بقاءِ عينِه and بقطعِ التصرفِ are idafas: no tanwin on the first word.'],
w: `هُوَ|it|pn|Mubtada
لُغَةً:|in the language|tm
الْحَبْسُ.|holding|khb
وَشَرْعًا:|and in the Shariah|tm
حَبْسُ|holding|khb
مَالٍ|wealth|md
يُمْكِنُ|that it is possible|vi|The sentence describes مالٍ
الِانْتِفَاعُ|to benefit|fa
بِهِ|from|pp
مَعَ|with|zf
بَقَاءِ|the remaining|md
عَيْنِهِ|of the item itself|md
بِقَطْعِ|by cutting off|jr|Goes with حبسُ
التَّصَرُّفِ|dealing|md
فِي|in|pr
رَقَبَتِهِ|the item itself|jr
عَلَى|for|pr|Goes with حبسُ
مَصْرِفٍ|a use|jr
مُبَاحٍ|permitted|sf:g` },

{ id: 'f-wasiyya', level: 3, book: 'fath-muin', vol: 1, page: 423, title: 'What a bequest is', topic: 'Bequests',
meaning: 'In the language it is joining, from "he joined the thing to such-and-such", because the one making the bequest has joined the good of his worldly life to the good of his afterlife. In the Shariah it is a donation of a right, assigned to what is after death.',
notes: ['وَصَى here is the light verb, "he joined", not وصَّى, "he bequeathed". The author explains it with وصله به.', 'الموصيَ is mansub as the ism of أنّ. On a word ending in ya the fatha is pronounced, while damma and kasra are not.', 'مضافٍ is read here as describing حقٍّ. If it describes تبرعٌ it is مضافٌ.'],
w: `هِيَ|it|pn|Mubtada
لُغَةً|in the language|tm
الْإِيصَالُ:|joining|khb
مِنْ|from|pr
وَصَى|he joined|vp|The fatha is estimated on the alif
الشَّيْءَ|the thing|mf
بِكَذَا|to such-and-such|pp
وَصَلَهُ|he joined it|vp
بِهِ،|to it|pp
لِأَنَّ|because|pt
الْمُوصِيَ|the one making the bequest|ina|The fatha shows on the ya
وَصَلَ|has joined|vp
خَيْرَ|the good|mf
دُنْيَاهُ|of his worldly life|md|The kasra is estimated on the alif
بِخَيْرِ|to the good|jr
عُقْبَاهُ.|of his afterlife|md|The kasra is estimated on the alif
وَشَرْعًا|and in the Shariah|tm
تَبَرُّعٌ|a donation|khb
بِحَقٍّ|of a right|jr
مُضَافٍ|assigned|sf:g|مُضَافٌ, describing تبرعٌ, is also possible
لِمَا|to what|pp
بَعْدَ|(is) after|zf
الْمَوْتِ.|death|md` },

{ id: 'f-lahn', level: 3, book: 'fath-muin', vol: 1, page: 99, title: 'Mistakes in reciting the Fatiha', topic: 'Salah',
meaning: "So if someone able, or someone who could have learned, replaces a letter with another, even dad with za', or makes a mistake that changes the meaning, such as kasra or damma on the ta' of an'amta, or kasra on the kaf of iyyaka, not damma on it: if he does that on purpose and knows it is haram, his prayer is invalid. Otherwise his recitation is.",
notes: ['The answer to لو أبدل is the whole condition فإن تعمد … بطلت صلاتُه. A condition sits inside a condition.', 'آخرَ takes fatha for jarr, without tanwin.', 'In وإلا فقراءتُه the verb is left out: "otherwise, his recitation is invalid". So it is marfu\'.', 'ضمِّها after لا is joined to كسرِ, so it is majrur too.'],
w: `فَلَوْ|so if|pt
أَبْدَلَ|replaces|vp
قَادِرٌ|someone able|fa
أَوْ|or|pt
مَنْ|someone who|nm|Joined to قادرٌ, in the place of raf'
أَمْكَنَهُ|was able|vp|The ه is its object, placed first
التَّعَلُّمُ|to learn|fa
حَرْفًا|a letter|mf|Object of أبدل
بِآخَرَ|with another|jr|Takes fatha in place of kasra: mamnu' min al-sarf
وَلَوْ|even if|pt
ضَادًا|a dad|khk|Khabar of a dropped كان
بِظَاءٍ|with a za'|jr
أَوْ|or|pt
لَحَنَ|makes a mistake|vp
لَحْنًا|a mistake|mt
يُغَيِّرُ|that changes|vi|The sentence describes لحنًا
الْمَعْنَى|the meaning|mf|The fatha is estimated on the alif
كَكَسْرِ|such as kasra|jr
تَاءِ|on the ta'|md
{أَنْعَمْتَ}|of an'amta|nm|Quoted as it is in the verse
أَوْ|or|pt
ضَمِّهَا|damma on it|at:g
وَكَسْرِ|and kasra|at:g
كَافِ|on the kaf|md
{إِيَّاكَ}|of iyyaka|nm|Quoted as it is in the verse
لَا|not|pt
ضَمِّهَا|damma on it|at:g
فَإِنْ|so if|pt
تَعَمَّدَ|he does on purpose|vp
ذَلِكَ|that|nm|Object, in the place of nasb
وَعَلِمَ|and knows|vp
تَحْرِيمَهُ|it is haram|mf
بَطَلَتْ|is invalid|vp
صَلَاتُهُ|his prayer|fa
وَإِلَّا|and otherwise|pt|إن + لا
فَقِرَاءَتُهُ.|his recitation|fa|Doer of a dropped verb: بطلت` },

{ id: 'f-kifaya', level: 3, book: 'fath-muin', vol: 1, page: 593, title: 'What a communal duty is', topic: 'Communal duties',
meaning: 'The ruling of a communal duty is that when those in whom there is sufficiency do it, the blame is lifted from them and from the rest. Everyone among the Muslims who has no excuse is sinful if they leave it, even if they did not know.',
notes: ['من فيهم كفايةٌ: مَن is the doer of فعله, and the sentence فيهم كفايةٌ is its sila. كفايةٌ is a mubtada placed late.', 'لا عذرَ is fixed on fatha: there is no excuse at all.', 'The ن of عن takes kasra before ال: عنِ الباقين. The ن of من takes fatha: منَ المسلمين.'],
w: `وَحُكْمُ|and the ruling|mub
فَرْضِ|of the duty|md
الْكِفَايَةِ|of sufficiency|md
أَنَّهُ|(is) that|pt
إِذَا|when|pt
فَعَلَهُ|do it|vp
مَنْ|those who|nm|Doer, in the place of raf'
فِيهِمْ|in them|pp|Khabar placed first
كِفَايَةٌ|(is) sufficiency|mub|Mubtada placed late
سَقَطَ|is lifted|vp
الْحَرَجُ|the blame|fa
عَنْهُ|from him|pp
وَعَنِ|and from|pr|Its nun takes kasra before ال
الْبَاقِينَ|the rest|jr|Jarr with ya: sound masculine plural
وَيَأْثَمُ|and is sinful|vi
كُلُّ|every|fa
مَنْ|one who|nm|Mudaf ilayh, in the place of jarr
لَا|no|pt
عُذْرَ|excuse|lan
لَهُ|has|pp
مِنَ|among|pr
الْمُسْلِمِينَ|the Muslims|jr|Jarr with ya: sound masculine plural
إِنْ|if|pt
تَرَكُوهُ|they leave it|vp
وَإِنْ|even if|pt
جَهِلُوا.|they did not know|vp` },

{ id: 'k-dad', level: 3, book: 'kanz-raghibin', vol: 1, page: 169, title: "Dad read as za'", topic: 'Salah',
meaning: "(If he replaces a dad) of it, meaning he says in its place (a za', it is not valid), meaning his recitation of that word, (in the more correct view), because he changed the wording. The second view is that it is valid, because telling the two letters apart is hard for many people.",
notes: ['Compare this with Fath al-Mu\'in 1:99 on the same ruling.', 'النظمَ is mansub. The masdar تغيير is mudaf to its doer (ه) and still takes an object, like its verb.', 'Nawawi\'s لم تصحّ has no named doer. Mahalli supplies قراءتُه. After لم the verb is majzum, and the doubled letter is given fatha to make it sayable.'],
w: `(وَلَوْ|and if|pt
أَبْدَلَ|he replaces|vp
ضَادًا)|a dad|mf
مِنْهَا|of it|pp|Of the Fatiha
أَيْ|meaning|pt
أَتَى|he says|vp|The fatha is estimated on the alif
بَدَلَهَا|in its place|zf
(بِظَاءٍ|a za'|jr
لَمْ|not|pt
تَصِحَّ)|is it valid|vj|Jazm with a hidden sukun. The fatha only eases the shadda
قِرَاءَتُهُ|his recitation|fa
لِتِلْكَ|of that|pp
الْكَلِمَةِ|word|sf:g|Badal, or adjective, of تلك
(فِي|in|pr
الْأَصَحِّ)|the more correct view|jr
لِتَغْيِيرِهِ|because he changed|jr
النَّظْمَ.|the wording|mf|Object of the masdar تغيير
وَالثَّانِي|and the second|mub|The damma is estimated on the ya
تَصِحُّ|it is valid|vi
لِعُسْرِ|because of the difficulty|jr
التَّمْيِيزِ|of telling apart|md
بَيْنَ|between|zf
الْحَرْفَيْنِ|the two letters|md|Jarr with ya, because it is dual
عَلَى|for|pr
كَثِيرٍ|many|jr
مِنَ|of|pr
النَّاسِ.|people|jr` },

{ id: 'k-qasr', level: 3, book: 'kanz-raghibin', vol: 1, page: 294, title: 'Which prayers are shortened', topic: 'Travel',
meaning: '(Only a four-rakat prayer is shortened) of the five, so there is no shortening in Subh and Maghrib, (one performed in its time, on a journey that is long and permitted), meaning allowed, whether it is an act of obedience, like travelling for Hajj and visiting the grave of the Prophet, Allah bless him and give him peace, or something else, like a trade journey.',
notes: ['مؤداةٌ is far from its noun. It describes رباعيةٌ, so it is marfu\', although the words just before it are majrur.', 'طاعةً is the khabar of كان, placed before it. وغيرَها is joined to it, so it is mansub.', 'لا قصرَ: fixed on fatha. إنما cancels the work of إنّ, and a verb can follow it.'],
w: `(إِنَّمَا|only|pt
تُقْصَرُ|is shortened|vip
رُبَاعِيَّةٌ)|a four-rakat prayer|nf
مِنَ|of|pr
الْخَمْسِ|the five|jr
فَلَا|so there is no|pt
قَصْرَ|shortening|lan
فِي|in|pr
الصُّبْحِ|Subh|jr
وَالْمَغْرِبِ|and Maghrib|at:g
(مُؤَدَّاةٌ|performed in its time|sf:n|Describes رباعيةٌ
فِي|on|pr
السَّفَرِ|the journey|jr
الطَّوِيلِ|long|sf:g
الْمُبَاحِ)|permitted|sf:g
أَيِ|meaning|pt
الْجَائِزِ|allowed|tf:g
طَاعَةً|an act of obedience|khk|Placed before كان
كَانَ|whether it is|vp
كَالسَّفَرِ|like travelling|jr
لِلْحَجِّ|for Hajj|jr
وَزِيَارَةِ|and visiting|at:g
قَبْرِ|the grave|md
النَّبِيِّ|of the Prophet|md
${SAW}
أَوْ|or|pt
غَيْرَهَا|something else|at:a|Joined to طاعةً
كَسَفَرِ|like a journey|jr
التِّجَارَةِ|of trade|md` },

{ id: 'k-jamaah', level: 3, book: 'kanz-raghibin', vol: 1, page: 253, title: 'Praying in congregation', topic: 'Congregation',
meaning: '(It), meaning the congregation, (is, in the obligatory prayers other than Jumu\'a, a stressed sunna). He, Allah bless him and give him peace, said: "Prayer in congregation is better than the prayer of one alone by twenty-seven degrees." The two shaykhs (Bukhari and Muslim) narrated it. (Nawawi corrects the ruling on the next page: see the first note.)',
notes: ['About the ruling: this is the view the Minhaj gives first. On the next page (1:254) Nawawi corrects it: "I say, the more correct view, stated by al-Shafi\'i, is that it is a communal duty" (قلت الأصح المنصوص أنها فرض كفاية).', 'غيرَ takes fatha here. Mahalli says so a few lines later: "غير with nasb, in the sense of إلا". Ramli repeats it in Nihayat al-Muhtaj and also allows it as a hal.', 'سنةٌ is the khabar of هي, after the long phrase في الفرائض غير الجمعة.', 'Numbers 20 to 90 show jarr with ya: وعشرينَ. The counted noun درجةً is singular and mansub as tamyiz.'],
w: `(هِيَ)|it|pn|Mubtada
أَيِ|meaning|pt
الْجَمَاعَةُ|the congregation|tf:n
(فِي|in|pr
الْفَرَائِضِ|the obligatory prayers|jr
غَيْرَ|other than|mus|The author himself says: with nasb, meaning إلا
الْجُمُعَةِ|Jumu'a|md
سُنَّةٌ|(is) a sunna|khb
مُؤَكَّدَةٌ)|stressed|sf:n
قَالَ|said|vp
${SAW}
«صَلَاةُ|the prayer|mub
الْجَمَاعَةِ|of the congregation|md
أَفْضَلُ|(is) better|khb|No tanwin: mamnu' min al-sarf
مِنْ|than|pr
صَلَاةِ|the prayer|jr
الْفَذِّ|of one alone|md
بِسَبْعٍ|by seven|jr
وَعِشْرِينَ|and twenty|at:g|Jarr with ya
دَرَجَةً»|degrees|tm
رَوَاهُ|narrated it|vp
الشَّيْخَانِ|the two shaykhs|fa|Raf' with alif, because it is dual` },

{ id: 'k-salam', level: 3, book: 'kanz-raghibin', vol: 2, page: 304, title: 'What salam (forward sale) is', topic: 'Sale',
meaning: 'The book of salam, and it is also called salaf. (It is the sale of something described), with jarr, (as a liability). This is its special feature that is agreed upon. It is also particular to the wording "salam" in the more correct view, as will come.',
notes: ['بيعُ موصوفٍ is an idafa: "the sale of something described". Mahalli says بالجر to stop you reading بيعٌ موصوفٌ, "a described sale".', 'Qalyubi explains why: it is jarr by idafa, not raf\' as an adjective. Shabramallisi, on Nihayat al-Muhtaj, notes what the raf\' reading would mean.', 'المتفقُ describes خاصتُه, so it is marfu\'.'],
w: `كِتَابُ|the book|khb|Khabar of a hidden mubtada: "this is the book of"
السَّلَمِ|of salam|md
وَيُقَالُ|and is said|vip
فِيهِ|for it|pp
السَّلَفُ|salaf|nf
(هُوَ|it|pn|Mubtada
بَيْعُ|(is) the sale|khb|One damma: it is mudaf
مَوْصُوفٍ)|of something described|md|The author himself says: with jarr
بِالْجَرِّ|with jarr|jr
(فِي|as|pr
الذِّمَّةِ)|a liability|jr
هَذِهِ|this|nm|Mubtada, in the place of raf'
خَاصَّتُهُ|(is) its special feature|khb
الْمُتَّفَقُ|agreed|sf:n
عَلَيْهَا|upon|pp
وَيَخْتَصُّ|and it is particular|vi
أَيْضًا|also|mt|Maf'ul mutlaq of a dropped verb
بِلَفْظِ|to the wording|jr
السَّلَمِ|salam|md
فِي|in|pr
الْأَصَحِّ|the more correct view|jr
كَمَا|as|pp
سَيَأْتِي|will come|vi|The damma is estimated on the ya` },
];

export const LEVELS = { 1: 'Starter', 2: 'Middle', 3: 'Hard' };
export const BOOK_NAMES = { 'fath-muin': "Fath al-Mu'in", 'kanz-raghibin': 'Kanz al-Raghibin' };

export function parseWords(raw) {
    return raw.trim().split('\n').map(l => {
        const [ar, en, r, note] = l.split('|').map(x => x.trim());
        const [role, c] = r.split(':');
        return { ar, en, role, case: c || (ROLES[role] || [])[2] || '-', note: note || '' };
    });
}
export const PASSAGES = RAW.map(({ w, ...p }) => ({ ...p, words: parseWords(w) }));
export const byId = id => PASSAGES.find(p => p.id === id) || null;
export const refOf = p => `${BOOK_NAMES[p.book]} ${p.vol}:${p.page}`;
export const fullText = p => p.words.map(w => w.ar).join(' ');
export const bareText = p => bare(fullText(p));

// The i'rab line shown for a word, in Arabic and English.
export function irabOf(w) {
    const r = ROLES[w.role]; if (!r) return { ar: '', en: '' };
    const verb = w.role[0] === 'v', c = CASES[w.case];
    const showCase = c && !verb;
    return { ar: r[0] + (showCase ? '، ' + c[0] : ''), en: r[1] + (showCase ? ', ' + c[1] : '') };
}

// ---------- Progress: spaced repetition. s = { seen: {id: {box, due, last, n}}, missed: {'id#i': 1} } ----------
const GAPS = [1, 3, 7, 16, 35, 80]; // days until the passage comes back, by box
const addDays = (key, n) => { const [y, m, d] = key.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
export const emptyState = () => ({ seen: {}, missed: {} });
export function cleanState(v) { return v && typeof v === 'object' && v.seen && v.missed ? v : emptyState(); }

// grade: 'good' (read it right), 'some' (a few mistakes), 'hard' (couldn't read it)
export function gradePassage(state, id, grade, today) {
    const old = state.seen[id] || { box: -1, n: 0 };
    // A second go on the same day never moves the passage further ahead.
    const up = old.last === today ? old.box : old.box + 1;
    const box = grade === 'good' ? Math.min(GAPS.length - 1, Math.max(0, up)) : grade === 'some' ? Math.max(0, old.box - 1) : 0;
    const gap = grade === 'good' ? GAPS[box] : grade === 'some' ? Math.min(2, GAPS[box]) : 1;
    return { ...state, seen: { ...state.seen, [id]: { box, n: old.n + 1, last: today, due: addDays(today, gap), grade } } };
}
export function toggleMissed(state, key) {
    const missed = { ...state.missed };
    if (missed[key]) delete missed[key]; else missed[key] = 1;
    return { ...state, missed };
}
// Next passage: whatever is due, oldest first, then an unread one in level order. level 0 = all.
export function nextPassage(state, today, level = 0, skip = '') {
    const pool = PASSAGES.filter(p => (!level || p.level === level) && p.id !== skip);
    const due = pool.filter(p => state.seen[p.id] && state.seen[p.id].due <= today).sort((a, b) => state.seen[a.id].due < state.seen[b.id].due ? -1 : 1);
    return due[0] || pool.find(p => !state.seen[p.id]) || null;
}
export function counts(state, today) {
    const ids = PASSAGES.map(p => p.id);
    return { total: ids.length, read: ids.filter(i => state.seen[i]).length, due: ids.filter(i => state.seen[i] && state.seen[i].due <= today).length, solid: ids.filter(i => state.seen[i] && state.seen[i].box >= 3).length };
}
