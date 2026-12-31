// The Urdu grammar course: 30 topics, one for each day. Written by Claude; no Urdu teacher has reviewed it.
// Row fields: Urdu | roman | the same words in Devanagari (only for phones that have a Hindi voice but no Urdu one) | English | other correct answers, split by ;
//   =  example        ?  choose the word (gap | English | right option | wrong options… | why)
//   +  put the words in order        >  write it yourself
// Checked by test/urdu.test.mjs: letters, field counts, matching word counts, gaps and options.
const RAW = `
# letters | Letters Arabic does not have | حروف
Urdu uses the Arabic letters you know, plus seven more: پ (p), ٹ (hard t), چ (ch), ڈ (hard d), ڑ (hard r), ژ (zh) and گ (g).
For ٹ ڈ ڑ, curl the tip of your tongue back to touch the roof of your mouth. The small ط on top marks these three.
Many Arabic letters lose their own sound. ث س ص are all “s”; ذ ز ض ظ are all “z”; ت ط are both “t”; ح ہ are both “h”.
= یہ پانی ہے۔ | yeh paani hai | यह पानी है। | This is water.
= چائے گرم ہے۔ | chaaye garam hai | चाय गरम है। | The tea is hot.
= لڑکا چھوٹا ہے۔ | larka chhota hai | लड़का छोटा है। | The boy is small.
= ٹوپی کہاں ہے؟ | topi kahan hai | टोपी कहाँ है? | Where is the cap?
? یہ میرا ___ ہے۔ | This is my house. | گھر | کھر | غھر | The “g” sound is گ, which is ک with an extra stroke. غ is a different sound.
? ___ کا مہینہ | the month of Ramadan | رمضان | رمزان | رمذان | It sounds like “z”, but the Arabic spelling stays: ض.
? وہ ایک ___ ہے۔ | He is a boy. | لڑکا | لرکا | لڈکا | The hard r is ڑ.
+ ڈاکٹر گھر پر ہے۔ | daaktar ghar par hai | डॉक्टर घर पर है। | The doctor is at home.
+ یہ ٹوپی چھوٹی ہے۔ | yeh topi chhoti hai | यह टोपी छोटी है। | This cap is small.
> یہ گرم چائے ہے۔ | yeh garam chaaye hai | यह गरम चाय है। | This is hot tea.

# breath | ہ and ھ, ں, and ی and ے | دو چشمی ہ
ہ is a full “h” sound: ہم (ham, we). ھ never stands alone. It adds breath to the letter before it: ک + ھ = کھ (kh), پ + ھ = پھ (ph), گھ، بھ، تھ، ٹھ، چھ، جھ.
ں has no sound of its own. It sends the vowel through the nose: میں (main), ہاں (haan, yes).
At the end of a word, ی is “ee” and ے is “e” or “ai”: لڑکی (larki, girl), لڑکے (larke, boys).
= ہاں، میں ٹھیک ہوں۔ | haan, main theek hoon | हाँ, मैं ठीक हूँ। | Yes, I am fine.
= یہ پھل میٹھا ہے۔ | yeh phal meetha hai | यह फल मीठा है। | This fruit is sweet.
= کھانا تیار ہے۔ | khaana tayyaar hai | खाना तैयार है। | The food is ready.
= وہ لڑکی پڑھتی ہے۔ | woh larki parhti hai | वह लड़की पढ़ती है। | That girl studies.
? ___ تیار ہے۔ | The food is ready. | کھانا | کہانا | کانا | “Kh” is one breathed letter, so it needs ھ. کانا means one-eyed.
? میں ٹھیک ___۔ | I am fine. | ہوں | ہون | ھوں | The word starts with a full h (ہ) and ends through the nose (ں).
? وہ ایک ___ ہے۔ | She is a girl. | لڑکی | لڑکے | لڑکا | Final ی is “ee”. لڑکے ends in “e” and means boys.
+ میرا گھر یہاں ہے۔ | mera ghar yahan hai | मेरा घर यहाँ है। | My house is here. | یہاں میرا گھر ہے
+ ہاں، کھانا میٹھا ہے۔ | haan, khaana meetha hai | हाँ, खाना मीठा है। | Yes, the food is sweet.
> ہاں، پھل یہاں ہے۔ | haan, phal yahan hai | हाँ, फल यहाँ है। | Yes, the fruit is here.

# tobe | I am, you are, he is | ہونا
Arabic leaves out “is”. Urdu never does: every such sentence ends with a form of ہونا (to be).
میں … ہوں (I am) · تم … ہو (you are, to friends) · آپ … ہیں (you are, polite) · یہ / وہ … ہے (he, she, it is) · ہم … ہیں (we are) · وہ … ہیں (they are).
Use آپ with teachers, elders and strangers. For one respected person, say وہ … ہیں, as if plural.
= میں طالبِ علم ہوں۔ | main taalib-e-ilm hoon | मैं तालिब-ए-इल्म हूँ। | I am a student.
= آپ کیسے ہیں؟ | aap kaise hain | आप कैसे हैं? | How are you? (polite)
= وہ میرے استاد ہیں۔ | woh mere ustaad hain | वह मेरे उस्ताद हैं। | He is my teacher. (with respect)
= ہم تیار ہیں۔ | ham tayyaar hain | हम तैयार हैं। | We are ready.
? آپ کہاں ___؟ | Where are you? (polite) | ہیں | ہے | ہو | آپ always takes ہیں, even for one person.
? میں گھر پر ___۔ | I am at home. | ہوں | ہے | ہیں | میں takes ہوں.
? تم کون ___؟ | Who are you? (to a friend) | ہو | ہیں | ہوں | تم takes ہو.
+ ہم مسجد میں ہیں۔ | ham masjid mein hain | हम मस्जिद में हैं। | We are in the mosque.
+ تم میرے دوست ہو۔ | tum mere dost ho | तुम मेरे दोस्त हो। | You are my friend.
> میں تیار ہوں۔ | main tayyaar hoon | मैं तैयार हूँ। | I am ready.

# order | The verb comes last | جملے کی ترتیب
The usual order is: who, then what, then the verb. میں (I) + چائے (tea) + پیتا ہوں (drink). Malayalam has the same order.
Time words come early: میں روز چائے پیتا ہوں (I drink tea every day).
To ask a yes or no question, put کیا at the start and change nothing else.
= میں قرآن پڑھتا ہوں۔ | main quraan parhta hoon | मैं क़ुरआन पढ़ता हूँ। | I read the Quran. (a man speaking)
= وہ روز مدرسے جاتی ہے۔ | woh roz madrase jaati hai | वह रोज़ मदरसे जाती है। | She goes to the madrasa every day.
= کیا آپ چائے پیتے ہیں؟ | kya aap chaaye peete hain | क्या आप चाय पीते हैं? | Do you drink tea?
= کیا یہ آپ کی کتاب ہے؟ | kya yeh aap ki kitaab hai | क्या यह आप की किताब है? | Is this your book?
? ___ آپ استاد ہیں؟ | Are you a teacher? | کیا | کون | کہاں | کیا at the start makes a yes or no question.
? وہ اردو ___۔ | He speaks Urdu. | بولتا ہے | ہے بولتا | بولنا | The verb is last, and ہے comes after بولتا.
? میں روز اخبار ___۔ | I read the newspaper every day. (a man speaking) | پڑھتا ہوں | ہوں پڑھتا | پڑھتا | ہوں closes the sentence. It cannot be moved or left out.
+ وہ روز اخبار پڑھتا ہے۔ | woh roz akhbaar parhta hai | वह रोज़ अख़बार पढ़ता है। | He reads the newspaper every day. | روز وہ اخبار پڑھتا ہے
+ کیا وہ گھر پر ہے؟ | kya woh ghar par hai | क्या वह घर पर है? | Is he at home?
> کیا آپ تیار ہیں؟ | kya aap tayyaar hain | क्या आप तैयार हैं? | Are you ready? (polite)

# gender | Every noun is masculine or feminine | مذکر اور مؤنث
As in Arabic, every noun has a gender, and other words change to match it.
Most nouns ending in ا or ہ are masculine: لڑکا (boy), دروازہ (door). Most ending in ی are feminine: روٹی (bread), گاڑی (car).
Learn the exceptions one at a time. پانی (water) and آدمی (man) are masculine. کتاب (book), مسجد (mosque), نماز (prayer) and چائے (tea) are feminine.
An Arabic word may change gender in Urdu, so do not trust the Arabic one: کتاب is masculine in Arabic and feminine in Urdu.
= دروازہ کھلا ہے۔ | darwaaza khula hai | दरवाज़ा खुला है। | The door is open.
= گاڑی نئی ہے۔ | gaari nayi hai | गाड़ी नई है। | The car is new.
= پانی ٹھنڈا ہے۔ | paani thanda hai | पानी ठंडा है। | The water is cold.
= مسجد بڑی ہے۔ | masjid bari hai | मस्जिद बड़ी है। | The mosque is big.
? پانی ___ ہے۔ | The water is cold. | ٹھنڈا | ٹھنڈی | ٹھنڈے | پانی ends in ی but is masculine.
? کتاب ___ ہے۔ | The book is good. | اچھی | اچھا | اچھے | کتاب is feminine in Urdu.
? کمرہ ___ ہے۔ | The room is big. | بڑا | بڑی | بڑے | کمرہ ends in ہ and is masculine.
+ روٹی گرم اور اچھی ہے۔ | roti garam aur achhi hai | रोटी गरम और अच्छी है। | The bread is hot and good. | روٹی اچھی اور گرم ہے
+ یہ دروازہ بڑا ہے۔ | yeh darwaaza bara hai | यह दरवाज़ा बड़ा है। | This door is big.
> یہ گاڑی اچھی ہے۔ | yeh gaari achhi hai | यह गाड़ी अच्छी है। | This car is good.

# plural | One and many | واحد اور جمع
Masculine nouns ending in ا or ہ change to ے: لڑکا becomes لڑکے, کمرہ becomes کمرے. Other masculine nouns stay the same: ایک گھر (one house), دو گھر (two houses).
Feminine nouns ending in ی add اں: لڑکی becomes لڑکیاں. Other feminine nouns add یں: کتاب becomes کتابیں.
There is no dual. Two is already plural.
= دو لڑکے باہر ہیں۔ | do larke baahar hain | दो लड़के बाहर हैं। | Two boys are outside.
= تین لڑکیاں اندر ہیں۔ | teen larkiyaan andar hain | तीन लड़कियाँ अंदर हैं। | Three girls are inside.
= یہ کتابیں نئی ہیں۔ | yeh kitaabein nayi hain | यह किताबें नई हैं। | These books are new.
= یہاں چار گھر ہیں۔ | yahan chaar ghar hain | यहाँ चार घर हैं। | There are four houses here.
? پانچ ___ | five books | کتابیں | کتابے | کتاب | A feminine noun that does not end in ی adds یں.
? دو ___ | two rooms | کمرے | کمرہ | کمریں | A masculine ہ ending changes to ے.
? تین ___ | three houses | گھر | گھرے | گھریں | A masculine noun without ا or ہ does not change.
+ یہاں دو مسجدیں ہیں۔ | yahan do masjidein hain | यहाँ दो मस्जिदें हैं। | There are two mosques here. | دو مسجدیں یہاں ہیں
+ چار لڑکے باہر ہیں۔ | chaar larke baahar hain | चार लड़के बाहर हैं। | Four boys are outside. | باہر چار لڑکے ہیں
> دو کتابیں یہاں ہیں۔ | do kitaabein yahan hain | दो किताबें यहाँ हैं। | Two books are here. | یہاں دو کتابیں ہیں

# adjectives | Describing words that change | صفت
An adjective ending in ا changes with its noun: بڑا (one masculine), بڑے (many masculine), بڑی (any feminine).
Feminine does not change for the plural: بڑی مسجد (big mosque), بڑی مسجدیں (big mosques).
Other adjectives never change: خوبصورت (beautiful), صاف (clean), گرم (hot), مشکل (difficult).
Unlike Arabic, the adjective comes before its noun: نیا گھر (new house).
= یہ نیا کمرہ ہے۔ | yeh naya kamra hai | यह नया कमरा है। | This is a new room.
= وہ اچھے لوگ ہیں۔ | woh achhe log hain | वह अच्छे लोग हैं। | They are good people.
= یہ چھوٹی مسجد خوبصورت ہے۔ | yeh chhoti masjid khoobsurat hai | यह छोटी मस्जिद ख़ूबसूरत है। | This small mosque is beautiful.
= سوال مشکل ہیں۔ | sawaal mushkil hain | सवाल मुश्किल हैं। | The questions are difficult.
? ___ کتابیں | old books | پرانی | پرانا | پرانیاں | The feminine form is the same for one and many: پرانی.
? دو ___ کمرے | two big rooms | بڑے | بڑا | بڑی | Masculine plural takes ے.
? یہ کپڑا ___ ہے۔ | This cloth is clean. | صاف | صافا | صافی | صاف does not end in ا, so it never changes.
+ یہ بہت اچھی کتاب ہے۔ | yeh bahut achhi kitaab hai | यह बहुत अच्छी किताब है। | This is a very good book.
+ وہ نئے لڑکے ہیں۔ | woh naye larke hain | वह नए लड़के हैं। | They are new boys.
> یہ بڑا گھر ہے۔ | yeh bara ghar hai | यह बड़ा घर है। | This is a big house.

# possession | Of and my: کا، کی، کے | اضافت
Put the owner first: احمد کا گھر (Ahmad’s house). This is the reverse of the Arabic mudaf order.
کا / کی / کے matches the thing owned, not the owner: احمد کا گھر، احمد کی کتاب، احمد کے دوست.
Pronouns have their own forms: میرا (my), تمہارا (your), آپ کا (your, polite), ہمارا (our), اس کا (his or her), ان کا (their). They change the same way: میری کتاب، میرے دوست.
= یہ احمد کی کتاب ہے۔ | yeh ahmad ki kitaab hai | यह अहमद की किताब है। | This is Ahmad’s book.
= میرا نام یوسف ہے۔ | mera naam yoosuf hai | मेरा नाम यूसुफ़ है। | My name is Yusuf.
= آپ کا گھر کہاں ہے؟ | aap ka ghar kahan hai | आप का घर कहाँ है? | Where is your house?
= مسجد کے دروازے کھلے ہیں۔ | masjid ke darwaaze khule hain | मस्जिद के दरवाज़े खुले हैं। | The doors of the mosque are open.
? یوسف ___ گاڑی | Yusuf’s car | کی | کا | کے | گاڑی is feminine. Yusuf being a man does not matter.
? ___ بھائی یہاں ہیں۔ | My brothers are here. | میرے | میرا | میری | “Brothers” is masculine plural.
? یہ ___ نماز کا وقت ہے۔ | This is the time of our prayer. | ہماری | ہمارا | ہمارے | نماز is feminine, so ہماری.
+ یہ میری بہن کا کمرہ ہے۔ | yeh meri behen ka kamra hai | यह मेरी बहन का कमरा है। | This is my sister’s room.
+ آپ کی کتاب یہاں ہے۔ | aap ki kitaab yahan hai | आप की किताब यहाँ है। | Your book is here. | یہاں آپ کی کتاب ہے
> یہ میرا گھر ہے۔ | yeh mera ghar hai | यह मेरा घर है। | This is my house.

# postpositions | In, on, from: words that come after | حروفِ جار
Arabic puts في and على before the noun. Urdu puts these words after it: گھر میں (in the house).
میں (in) · پر (on, at) · سے (from, with, by) · تک (until, up to) · کو (to).
Some have two parts: کے ساتھ (with someone), کے لیے (for), کے بعد (after), کے پاس (near, or “has”).
= کتاب میز پر ہے۔ | kitaab mez par hai | किताब मेज़ पर है। | The book is on the table.
= میں کیرالا سے ہوں۔ | main kerala se hoon | मैं केरला से हूँ। | I am from Kerala.
= نماز کے بعد درس ہے۔ | namaaz ke baad dars hai | नमाज़ के बाद दर्स है। | There is a lesson after the prayer.
= یہ آپ کے لیے ہے۔ | yeh aap ke liye hai | यह आप के लिए है। | This is for you.
? وہ مسجد ___ ہے۔ | He is in the mosque. | میں | سے | تک | “In” is میں, after the noun.
? صبح سے شام ___ | from morning until evening | تک | پر | کو | سے … تک means from … until.
? میں دوست ___ ساتھ ہوں۔ | I am with a friend. | کے | کا | کی | The phrase is always کے ساتھ.
+ احمد گھر میں ہے۔ | ahmad ghar mein hai | अहमद घर में है। | Ahmad is in the house.
+ یہ کتاب میرے لیے ہے۔ | yeh kitaab mere liye hai | यह किताब मेरे लिए है। | This book is for me.
> میں مسجد میں ہوں۔ | main masjid mein hoon | मैं मस्जिद में हूँ। | I am in the mosque.

# oblique | How nouns change before میں، پر، سے | امالہ
When a word such as میں، پر، سے، کو or کا follows, the noun before it may change.
Masculine ا or ہ becomes ے: کمرہ becomes کمرے میں (in the room). Every plural takes وں: لڑکوں کو (to the boys), کتابوں میں (in the books).
Adjectives and میرا change too: میرے بڑے کمرے میں (in my big room). Pronouns change: یہ becomes اس, وہ becomes اُس. In the plural both become ان.
= بچے کمرے میں ہیں۔ | bachche kamre mein hain | बच्चे कमरे में हैं। | The children are in the room.
= لڑکوں کا کمرہ اوپر ہے۔ | larkon ka kamra oopar hai | लड़कों का कमरा ऊपर है। | The boys’ room is upstairs.
= اس کتاب میں دس باب ہیں۔ | is kitaab mein das baab hain | इस किताब में दस बाब हैं। | There are ten chapters in this book.
= میں مدرسے سے آیا ہوں۔ | main madrase se aaya hoon | मैं मदरसे से आया हूँ। | I have come from the madrasa. (a man speaking)
? وہ ___ میں ہے۔ | He is in the room. | کمرے | کمرہ | کمروں | کمرہ becomes کمرے before میں. کمروں would be many rooms.
? ___ میں علم ہے۔ | There is knowledge in books. | کتابوں | کتابیں | کتاب | A plural before میں ends in وں.
? ___ گھر میں کون ہے؟ | Who is in this house? | اس | یہ | ان | یہ becomes اس before a noun with میں.
+ بچہ دروازے پر ہے۔ | bachcha darwaaze par hai | बच्चा दरवाज़े पर है। | The child is at the door.
+ میں مدرسے میں ہوں۔ | main madrase mein hoon | मैं मदरसे में हूँ। | I am in the madrasa.
> وہ کمرے میں ہے۔ | woh kamre mein hai | वह कमरे में है। | He is in the room.

# ko | To me, to you: کو | مجھے، آپ کو
کو marks the person who receives something or feels something. مجھ کو is usually shortened to مجھے, تم کو to تمہیں, اس کو to اسے, ہم کو to ہمیں, ان کو to انہیں.
Many feelings “come to” you in Urdu: مجھے بھوک لگی ہے (hunger has struck me: I am hungry).
Knowing a language or skill “comes to” you too: مجھے اردو آتی ہے. The verb matches اردو (feminine), not you.
= مجھے بھوک لگی ہے۔ | mujhe bhook lagi hai | मुझे भूख लगी है। | I am hungry.
= مجھے تھوڑی اردو آتی ہے۔ | mujhe thori urdu aati hai | मुझे थोड़ी उर्दू आती है। | I know a little Urdu.
= آپ کو یہ کتاب پسند ہے؟ | aap ko yeh kitaab pasand hai | आप को यह किताब पसंद है? | Do you like this book?
= استاد کو سلام کہنا۔ | ustaad ko salaam kehna | उस्ताद को सलाम कहना। | Say salam to the teacher.
? ___ پیاس لگی ہے۔ | I am thirsty. | مجھے | میں | میرا | Thirst comes “to me”: مجھے.
? آپ ___ عربی آتی ہے؟ | Do you know Arabic? | کو | کا | نے | A skill comes “to you”: آپ کو.
? احمد کو چائے پسند ___۔ | Ahmad likes tea. | ہے | ہیں | ہوں | The verb matches چائے (one thing), not Ahmad.
+ مجھے یہ گھر پسند ہے۔ | mujhe yeh ghar pasand hai | मुझे यह घर पसंद है। | I like this house. | یہ گھر مجھے پسند ہے
+ مجھے عربی آتی ہے۔ | mujhe arabi aati hai | मुझे अरबी आती है। | I know Arabic. | عربی مجھے آتی ہے
> مجھے چائے پسند ہے۔ | mujhe chaaye pasand hai | मुझे चाय पसंद है। | I like tea.

# habitual | What you do every day | فعل حال
Take نا off the verb, add تا (masculine), تی (feminine) or تے (masculine plural and آپ), then ہوں / ہے / ہیں.
پڑھنا (to read): میں پڑھتا ہوں (a man), میں پڑھتی ہوں (a woman), آپ پڑھتے ہیں, وہ پڑھتے ہیں.
Use it for habits and general facts, not for what is happening right now.
= میں صبح جلدی اٹھتا ہوں۔ | main subah jaldi uthta hoon | मैं सुबह जल्दी उठता हूँ। | I get up early in the morning. (a man speaking)
= میری ماں قرآن پڑھتی ہیں۔ | meri maan quraan parhti hain | मेरी माँ क़ुरआन पढ़ती हैं। | My mother reads the Quran. (with respect)
= ہم یہاں رہتے ہیں۔ | ham yahan rehte hain | हम यहाँ रहते हैं। | We live here.
= آپ کیا کام کرتے ہیں؟ | aap kya kaam karte hain | आप क्या काम करते हैं? | What work do you do?
? میری بہن مدرسے میں ___ ہے۔ | My sister teaches in a madrasa. | پڑھاتی | پڑھاتا | پڑھاتے | She is feminine, so تی.
? وہ لوگ اردو ___ ہیں۔ | Those people speak Urdu. | بولتے | بولتا | بولتی | Masculine or mixed plural takes تے.
? وہ روز یہاں آتا ___۔ | He comes here every day. | ہے | ہیں | ہوں | One man, spoken of plainly: ہے.
+ ہم رات کو پڑھتے ہیں۔ | ham raat ko parhte hain | हम रात को पढ़ते हैं। | We study at night. | رات کو ہم پڑھتے ہیں
+ وہ بہت اچھا بولتا ہے۔ | woh bahut achha bolta hai | वह बहुत अच्छा बोलता है। | He speaks very well.
> وہ یہاں رہتا ہے۔ | woh yahan rehta hai | वह यहाँ रहता है। | He lives here.

# continuous | What is happening now | رہا ہے
Bare verb + رہا (masculine), رہی (feminine) or رہے (masculine plural and آپ) + ہوں / ہے / ہیں.
میں پڑھتا ہوں = I read (as a habit). میں پڑھ رہا ہوں = I am reading (now).
It can also mean a near plan, as in English: میں کل جا رہا ہوں (I am going tomorrow).
= میں کھانا کھا رہا ہوں۔ | main khaana kha raha hoon | मैं खाना खा रहा हूँ। | I am eating. (a man speaking)
= بارش ہو رہی ہے۔ | baarish ho rahi hai | बारिश हो रही है। | It is raining.
= آپ کیا کر رہے ہیں؟ | aap kya kar rahe hain | आप क्या कर रहे हैं? | What are you doing?
= بچے کھیل رہے ہیں۔ | bachche khel rahe hain | बच्चे खेल रहे हैं। | The children are playing.
? وہ خط لکھ ___ ہے۔ | She is writing a letter. | رہی | رہا | رہے | The verb matches her, not the letter: رہی.
? میں ابھی آ رہا ___۔ | I am coming now. (a man speaking) | ہوں | ہے | ہیں | میں always closes with ہوں.
? امام صاحب نماز پڑھا ___ ہیں۔ | The imam is leading the prayer. | رہے | رہا | رہی | Respect uses the plural: رہے ہیں.
+ ہم مسجد جا رہے ہیں۔ | ham masjid ja rahe hain | हम मस्जिद जा रहे हैं। | We are going to the mosque.
+ وہ ابھی سو رہا ہے۔ | woh abhi so raha hai | वह अभी सो रहा है। | He is sleeping now. | ابھی وہ سو رہا ہے
> وہ کتاب پڑھ رہا ہے۔ | woh kitaab parh raha hai | वह किताब पढ़ रहा है। | He is reading a book.

# questions | Asking who, what, where, when | سوالیہ الفاظ
کون (who) · کیا (what) · کہاں (where) · کب (when) · کیوں (why) · کیسے (how) · کتنا (how much) · کون سا (which).
The question word usually sits just before the verb, not at the start: آپ کہاں رہتے ہیں؟
کتنا and کون سا change like بڑا: کتنے لوگ (how many people), کتنی کتابیں (how many books).
Before کا، کو، نے, the word کون becomes کس: یہ کس کا ہے؟ (Whose is this?)
= آپ کب آئیں گے؟ | aap kab aayenge | आप कब आएँगे? | When will you come?
= یہ کس کی کتاب ہے؟ | yeh kis ki kitaab hai | यह किस की किताब है? | Whose book is this?
= یہ کتنے کا ہے؟ | yeh kitne ka hai | यह कितने का है? | How much is this?
= وہ کیوں رو رہا ہے؟ | woh kyon ro raha hai | वह क्यों रो रहा है? | Why is he crying?
? آپ ___ رہتے ہیں؟ | Where do you live? | کہاں | کب | کون | Where is کہاں.
? ___ لوگ آئے؟ | How many people came? | کتنے | کتنا | کتنی | لوگ is masculine plural.
? یہ ___ کا گھر ہے؟ | Whose house is this? | کس | کون | کیا | کون becomes کس before کا.
+ درس کب شروع ہوتا ہے؟ | dars kab shuru hota hai | दर्स कब शुरू होता है? | When does the lesson start?
+ آپ کا نام کیا ہے؟ | aap ka naam kya hai | आप का नाम क्या है? | What is your name?
> وہ کہاں ہے؟ | woh kahan hai | वह कहाँ है? | Where is he?

# was | Was and were | تھا، تھی، تھے
تھا (masculine), تھی (feminine), تھے (masculine plural and respect), تھیں (feminine plural and respect). They match gender, not person: a man says میں تھا, a woman says میں تھی.
Put them in place of ہے to move a sentence into the past: میں پڑھتا تھا (I used to read), میں پڑھ رہا تھا (I was reading).
= کل موسم اچھا تھا۔ | kal mausam achha tha | कल मौसम अच्छा था। | The weather was good yesterday.
= میں گھر پر تھی۔ | main ghar par thi | मैं घर पर थी। | I was at home. (a woman speaking)
= پہلے ہم وہاں رہتے تھے۔ | pehle ham wahan rehte the | पहले हम वहाँ रहते थे। | We used to live there before.
= وہ نماز پڑھ رہے تھے۔ | woh namaaz parh rahe the | वह नमाज़ पढ़ रहे थे। | They were praying.
? کتاب میز پر ___۔ | The book was on the table. | تھی | تھا | تھے | کتاب is feminine.
? میرے دادا عالم ___۔ | My grandfather was a scholar. | تھے | تھا | تھی | Respect uses the plural: تھے.
? وہ سو ___ تھا۔ | He was sleeping. | رہا | رہی | رہے | One man: رہا تھا.
+ وہ کل مسجد میں تھا۔ | woh kal masjid mein tha | वह कल मस्जिद में था। | He was in the mosque yesterday. | کل وہ مسجد میں تھا
+ ہم بہت خوش تھے۔ | ham bahut khush the | हम बहुत ख़ुश थे। | We were very happy.
> چائے گرم تھی۔ | chaaye garam thi | चाय गरम थी। | The tea was hot.

# pastgo | He went, she came | فعل ماضی
For the simple past, take نا off and add ا / ی / ے / یں: بیٹھنا becomes بیٹھا، بیٹھی، بیٹھے.
After a vowel, ا becomes یا: آنا becomes آیا، آئی، آئے. One common verb is irregular: جانا becomes گیا، گئی، گئے.
With verbs of going, coming, sitting and sleeping, the verb matches the person who did it. Add ہے for “has”: وہ آیا ہے (he has come).
= میں کل مسجد گیا۔ | main kal masjid gaya | मैं कल मस्जिद गया। | I went to the mosque yesterday. (a man speaking)
= مہمان آئے ہیں۔ | mehmaan aaye hain | मेहमान आए हैं। | Guests have come.
= فاطمہ گھر گئی۔ | faatima ghar gayi | फ़ातिमा घर गई। | Fatima went home.
= بچہ دیر سے سویا۔ | bachcha der se soya | बच्चा देर से सोया। | The child slept late.
? میری بہن کل ___۔ | My sister came yesterday. | آئی | آیا | آئے | She is feminine: آئی.
? وہ لوگ کب ___؟ | When did those people go? | گئے | گیا | گئی | لوگ is masculine plural.
? احمد وہاں ___۔ | Ahmad sat there. | بیٹھا | بیٹھی | بیٹھتا | The past is بیٹھا. بیٹھتا needs ہے and means “sits”.
+ وہ گھر گیا ہے۔ | woh ghar gaya hai | वह घर गया है। | He has gone home.
+ ہم رات کو آئے۔ | ham raat ko aaye | हम रात को आए। | We came at night. | رات کو ہم آئے
> وہ کل آیا۔ | woh kal aaya | वह कल आया। | He came yesterday. | کل وہ آیا

# ne | He read a book: نے | نے کا استعمال
When a verb has an object (read what? ate what?), the simple past needs نے after the doer.
The verb then matches the object, not the doer: احمد نے کتاب پڑھی (کتاب is feminine), فاطمہ نے خط لکھا (خط is masculine).
Forms: میں نے، تم نے، آپ نے، ہم نے، اس نے (he, she), انہوں نے (they). Irregular pasts: کرنا becomes کیا / کی, دینا becomes دیا / دی, لینا becomes لیا / لی.
If the object takes کو, the verb stays masculine: میں نے لڑکی کو دیکھا.
= میں نے قرآن پڑھا۔ | main ne quraan parha | मैं ने क़ुरआन पढ़ा। | I read the Quran.
= احمد نے روٹی کھائی۔ | ahmad ne roti khaayi | अहमद ने रोटी खाई। | Ahmad ate bread.
= انہوں نے نماز پڑھی۔ | unhon ne namaaz parhi | उन्हों ने नमाज़ पढ़ी। | They prayed.
= استاد نے مجھے کتاب دی۔ | ustaad ne mujhe kitaab di | उस्ताद ने मुझे किताब दी। | The teacher gave me a book.
? میں ___ چائے پی۔ | I drank tea. | نے | کو | سے | “Drank” has an object, so the doer takes نے.
? احمد نے کتاب ___۔ | Ahmad read a book. | پڑھی | پڑھا | پڑھے | The verb matches کتاب, not Ahmad.
? فاطمہ نے خط ___۔ | Fatima wrote a letter. | لکھا | لکھی | لکھتی | خط is masculine, so لکھا even though Fatima is a woman.
+ اس نے دروازہ کھولا۔ | us ne darwaaza khola | उस ने दरवाज़ा खोला। | He opened the door.
+ ہم نے کھانا کھایا۔ | ham ne khaana khaaya | हम ने खाना खाया। | We ate food.
> میں نے کتاب پڑھی۔ | main ne kitaab parhi | मैं ने किताब पढ़ी। | I read a book. (in the past)

# noNe | Verbs that never take نے | بغیر نے کے
Three common verbs have objects but still refuse نے: لانا (to bring), بولنا (to speak), بھولنا (to forget). The verb matches the doer: وہ کتاب لایا.
کہنا (to say) does take نے: اس نے کہا (he said). So: وہ بولا, but اس نے کہا.
نے is only for the past forms you met yesterday. It never goes with تا ہے، رہا ہے or the future.
= وہ پھل لایا۔ | woh phal laaya | वह फल लाया। | He brought fruit.
= میں آپ کا نام بھول گیا۔ | main aap ka naam bhool gaya | मैं आप का नाम भूल गया। | I forgot your name. (a man speaking)
= وہ سچ بولی۔ | woh sach boli | वह सच बोली। | She spoke the truth.
= اس نے کہا کہ وہ آئے گا۔ | us ne kaha ke woh aayega | उस ने कहा कि वह आएगा। | He said that he will come.
? ___ کتاب لایا۔ | He brought the book. | وہ | اس نے | اس | لانا never takes نے.
? ___ کہا، "بیٹھ جاؤ۔" | He said, “Sit down.” | اس نے | وہ | اسے | کہنا takes نے.
? ___ روز کتاب پڑھتا ہے۔ | He reads a book every day. | وہ | اس نے | اس کو | A habit is not the simple past, so no نے.
+ فاطمہ چائے لائی۔ | faatima chaaye laayi | फ़ातिमा चाय लाई। | Fatima brought tea.
+ اس نے سچ کہا۔ | us ne sach kaha | उस ने सच कहा। | He told the truth.
> وہ پانی لایا۔ | woh paani laaya | वह पानी लाया। | He brought water.

# future | What you will do | فعل مستقبل
Bare verb + an ending for the person + گا (masculine), گی (feminine) or گے (plural).
میں کروں گا / گی · وہ کرے گا / گی · تم کرو گے / گی · ہم، آپ کریں گے.
It matches the doer, and نے is never used. ہونا becomes ہوگا (will be). کل can mean tomorrow or yesterday, and the verb shows which.
= میں کل آؤں گا۔ | main kal aaoonga | मैं कल आऊँगा। | I will come tomorrow. (a man speaking)
= ہم ان شاء اللہ حج کریں گے۔ | ham in sha allah hajj karenge | हम इन शा अल्लाह हज करेंगे। | We will do hajj, in sha Allah.
= وہ کل خط لکھے گی۔ | woh kal khat likhegi | वह कल ख़त लिखेगी। | She will write a letter tomorrow.
= کیا آپ میری مدد کریں گے؟ | kya aap meri madad karenge | क्या आप मेरी मदद करेंगे? | Will you help me?
? میں کل ___ گا۔ | I will go tomorrow. (a man speaking) | جاؤں | جائے | جائیں | میں takes وں.
? آپ کب آئیں ___؟ | When will you come? | گے | گا | ہیں | آپ takes the plural: گے.
? میری ماں کھانا پکائیں ___۔ | My mother will cook food. | گی | گا | گے | A woman takes گی, also with respect.
+ ہم کل ملیں گے۔ | ham kal milenge | हम कल मिलेंगे। | We will meet tomorrow. | کل ہم ملیں گے
+ وہ اردو سیکھے گا۔ | woh urdu seekhega | वह उर्दू सीखेगा। | He will learn Urdu.
> میں کتاب پڑھوں گا۔ | main kitaab parhoonga | मैं किताब पढ़ूँगा। | I will read a book. | میں کتاب پڑھوں گی

# commands | Asking politely | حکم اور درخواست
Three levels: تو کر (very close, or in dua to Allah), تم کرو (to friends and children), آپ کیجیے or کریں (polite).
Most polite forms add یے: بیٹھیے (please sit), آئیے (please come). Four are irregular: کیجیے (do), دیجیے (give), لیجیے (take), پیجیے (drink).
To tell someone not to, put نہ or مت before the verb: مت جاؤ (don’t go), نہ جائیے (please don’t go).
= یہاں بیٹھیے۔ | yahan baithiye | यहाँ बैठिए। | Please sit here.
= ذرا پانی دیجیے۔ | zara paani deejiye | ज़रा पानी दीजिए। | Please give me some water.
= دروازہ بند کرو۔ | darwaaza band karo | दरवाज़ा बंद करो। | Close the door. (to a friend)
= شور مت کرو۔ | shor mat karo | शोर मत करो। | Don’t make noise.
? استاد صاحب، یہاں ___۔ | Teacher, please sit here. | بیٹھیے | بیٹھو | بیٹھ | A teacher needs the آپ form.
? آپ یہ کتاب ___۔ | Please take this book. | لیجیے | لو | لیے | The polite form of لینا is لیجیے.
? بچو، شور ___ کرو۔ | Children, don’t make noise. | مت | نہیں ہے | کیا | مت forbids something. نہیں only states that it does not happen.
+ آپ میرے ساتھ آئیے۔ | aap mere saath aaiye | आप मेरे साथ आइए। | Please come with me. | میرے ساتھ آپ آئیے
+ یہ کتاب مجھے دیجیے۔ | yeh kitaab mujhe deejiye | यह किताब मुझे दीजिए। | Please give me this book. | مجھے یہ کتاب دیجیے
> یہاں آئیے۔ | yahan aaiye | यहाँ आइए। | Please come here.

# negation | Saying no | نہیں
Put نہیں just before the verb: میں نہیں جانتا (I don’t know).
After نہیں, the closing ہوں / ہے / ہیں is often dropped with تا, تی and تے: وہ گوشت نہیں کھاتا.
But if ہے is the only verb, keep it: یہ صحیح نہیں ہے (this is not right).
کوئی نہیں means nobody, کچھ نہیں nothing, کبھی نہیں never.
= میں چائے نہیں پیتا۔ | main chaaye nahin peeta | मैं चाय नहीं पीता। | I don’t drink tea. (a man speaking)
= یہ صحیح نہیں ہے۔ | yeh sahih nahin hai | यह सही नहीं है। | This is not right.
= گھر میں کوئی نہیں ہے۔ | ghar mein koi nahin hai | घर में कोई नहीं है। | There is nobody in the house.
= وہ کبھی جھوٹ نہیں بولتی۔ | woh kabhi jhoot nahin bolti | वह कभी झूठ नहीं बोलती। | She never lies.
? میں کل ___ آؤں گا۔ | I will not come tomorrow. (a man speaking) | نہیں | مت | کوئی | A plain “not” is نہیں. مت is only for commands.
? میرے پاس ___ نہیں ہے۔ | I have nothing. | کچھ | کوئی | کبھی | کچھ نہیں is nothing. کوئی نہیں is nobody.
? وہ گھر پر نہیں ___۔ | He is not at home. | ہے | آتا | تا | ہے is the only verb here, so it stays.
+ مجھے یہ پسند نہیں ہے۔ | mujhe yeh pasand nahin hai | मुझे यह पसंद नहीं है। | I don’t like this. | یہ مجھے پسند نہیں ہے
+ وہ یہاں نہیں رہتا۔ | woh yahan nahin rehta | वह यहाँ नहीं रहता। | He does not live here.
> میں تیار نہیں ہوں۔ | main tayyaar nahin hoon | मैं तैयार नहीं हूँ। | I am not ready.

# want | I want | چاہنا اور چاہیے
To want a thing: مجھے … چاہیے. مجھے پانی چاہیے (I need or want water). It uses مجھے, not میں.
To want to do something: verb + چاہتا / چاہتی / چاہتے. میں اردو سیکھنا چاہتا ہوں (I want to learn Urdu). It uses میں.
For a polite wish: میں … چاہوں گا / گی (I would like).
= مجھے ایک کتاب چاہیے۔ | mujhe ek kitaab chaahiye | मुझे एक किताब चाहिए। | I want a book.
= میں عالم بننا چاہتا ہوں۔ | main aalim banna chaahta hoon | मैं आलिम बनना चाहता हूँ। | I want to become a scholar. (a man speaking)
= آپ کو کیا چاہیے؟ | aap ko kya chaahiye | आप को क्या चाहिए? | What do you want?
= وہ گھر جانا چاہتی ہے۔ | woh ghar jaana chaahti hai | वह घर जाना चाहती है। | She wants to go home.
? ___ چائے چاہیے۔ | I want tea. | مجھے | میں | میرا | چاہیے goes with مجھے.
? میں اردو ___ چاہتا ہوں۔ | I want to learn Urdu. (a man speaking) | سیکھنا | سیکھ | سیکھتا | Use the نا form before چاہتا.
? وہ لوگ کیا کرنا ___ ہیں؟ | What do those people want to do? | چاہتے | چاہیے | چاہتا | “Want to do” is چاہتے for plural.
+ مجھے تھوڑا پانی چاہیے۔ | mujhe thora paani chaahiye | मुझे थोड़ा पानी चाहिए। | I want a little water. | تھوڑا پانی مجھے چاہیے
+ ہم اردو سیکھنا چاہتے ہیں۔ | ham urdu seekhna chaahte hain | हम उर्दू सीखना चाहते हैं। | We want to learn Urdu.
> مجھے چائے چاہیے۔ | mujhe chaaye chaahiye | मुझे चाय चाहिए। | I want tea.

# can | Can and could | سکنا
Bare verb + سکتا / سکتی / سکتے + ہوں / ہے / ہیں. میں آ سکتا ہوں (I can come).
In the past, سکا means managed to: میں نہیں آ سکا (I could not come). It never takes نے.
To ask permission: کیا میں اندر آ سکتا ہوں؟ (May I come in?)
= میں اردو پڑھ سکتا ہوں۔ | main urdu parh sakta hoon | मैं उर्दू पढ़ सकता हूँ। | I can read Urdu. (a man speaking)
= کیا آپ آہستہ بول سکتے ہیں؟ | kya aap aahista bol sakte hain | क्या आप आहिस्ता बोल सकते हैं? | Can you speak slowly?
= وہ کل نہیں آ سکی۔ | woh kal nahin aa saki | वह कल नहीं आ सकी। | She could not come yesterday.
= ہم یہاں بیٹھ سکتے ہیں۔ | ham yahan baith sakte hain | हम यहाँ बैठ सकते हैं। | We can sit here.
? میں یہ ___ سکتا ہوں۔ | I can do this. (a man speaking) | کر | کرنا | کرتا | Before سکنا use the bare verb, without نا.
? کیا وہ گاڑی چلا ___ ہے؟ | Can she drive a car? | سکتی | سکتا | سکتے | She is feminine.
? ___ نہیں جا سکا۔ | I could not go. (a man speaking) | میں | میں نے | مجھے | سکنا never takes نے.
+ آپ یہاں بیٹھ سکتے ہیں۔ | aap yahan baith sakte hain | आप यहाँ बैठ सकते हैं। | You can sit here. | یہاں آپ بیٹھ سکتے ہیں
+ وہ عربی بول سکتا ہے۔ | woh arabi bol sakta hai | वह अरबी बोल सकता है। | He can speak Arabic.
> وہ آ سکتا ہے۔ | woh aa sakta hai | वह आ सकता है। | He can come.

# must | Have to, must, should | ہے، پڑتا ہے، چاہیے
All three use مجھے and the نا form of the verb.
مجھے جانا ہے (I have to go) · مجھے جانا پڑا (I was forced to go) · مجھے جانا چاہیے (I should go).
If there is an object, نا changes to match it: نماز is feminine, so مجھے نماز پڑھنی ہے.
= مجھے گھر جانا ہے۔ | mujhe ghar jaana hai | मुझे घर जाना है। | I have to go home.
= ہمیں نماز پڑھنی ہے۔ | hamein namaaz parhni hai | हमें नमाज़ पढ़नी है। | We have to pray.
= آپ کو آرام کرنا چاہیے۔ | aap ko aaraam karna chaahiye | आप को आराम करना चाहिए। | You should rest.
= مجھے انتظار کرنا پڑا۔ | mujhe intezaar karna para | मुझे इंतज़ार करना पड़ा। | I had to wait.
? ___ جانا ہے۔ | I have to go. | مجھے | میں | میں نے | Duty comes “to me”: مجھے.
? مجھے کتاب ___ ہے۔ | I have to read a book. | پڑھنی | پڑھنا | پڑھنے | کتاب is feminine, so پڑھنی.
? تمہیں سچ بولنا ___۔ | You should speak the truth. | چاہیے | چاہتے | چاہتا | “Should” is always چاہیے.
+ آپ کو دوا لینی چاہیے۔ | aap ko dawa leni chaahiye | आप को दवा लेनी चाहिए। | You should take medicine.
+ مجھے کل جانا ہے۔ | mujhe kal jaana hai | मुझे कल जाना है। | I have to go tomorrow. | کل مجھے جانا ہے
> مجھے جانا چاہیے۔ | mujhe jaana chaahiye | मुझे जाना चाहिए। | I should go.

# apna | One’s own: اپنا | اپنا، اپنی، اپنے
When the owner is also the subject of the sentence, say اپنا, not میرا or اس کا: میں اپنی کتاب پڑھتا ہوں (I read my book).
It removes a doubt that English and Arabic leave open. وہ اپنے گھر گیا: he went to his own house. وہ اس کے گھر گیا: he went to another person’s house.
It cannot be the subject itself: میرا گھر یہاں ہے, never اپنا.
= میں اپنا کام کر رہا ہوں۔ | main apna kaam kar raha hoon | मैं अपना काम कर रहा हूँ। | I am doing my work. (a man speaking)
= وہ اپنے بھائی کے ساتھ آیا۔ | woh apne bhaai ke saath aaya | वह अपने भाई के साथ आया। | He came with his brother.
= اپنی کتاب لائیے۔ | apni kitaab laaiye | अपनी किताब लाइए। | Please bring your book.
= فاطمہ نے اپنا نام لکھا۔ | faatima ne apna naam likha | फ़ातिमा ने अपना नाम लिखा। | Fatima wrote her name.
? میں ___ ماں سے ملا۔ | I met my mother. (a man speaking) | اپنی | میری | اپنا | The owner is the subject, so اپنی. It matches ماں.
? ___ بھائی یہاں ہے۔ | My brother is here. | میرا | اپنا | اپنی | “My brother” is itself the subject, so میرا.
? وہ ___ گھر میں ہے۔ | He is in his own house. | اپنے | اپنا | اس کا | Before میں, اپنا becomes اپنے.
+ وہ اپنی گاڑی لایا۔ | woh apni gaari laaya | वह अपनी गाड़ी लाया। | He brought his car.
+ اپنا نام یہاں لکھیے۔ | apna naam yahan likhiye | अपना नाम यहाँ लिखिए। | Please write your name here. | یہاں اپنا نام لکھیے
> وہ اپنے گھر گیا۔ | woh apne ghar gaya | वह अपने घर गया। | He went to his (own) house.

# kar | Doing one thing, then another: کر | کر کے
To join two actions by the same person, add کر to the first bare verb: نماز پڑھ کر سویا (he prayed and then slept).
With کرنا itself, use کے: کام کر کے (having worked).
Only the last verb shows time and gender. It often replaces “and”: گھر جا کر کھانا کھاؤ (go home and eat).
= میں نماز پڑھ کر آؤں گا۔ | main namaaz parh kar aaoonga | मैं नमाज़ पढ़ कर आऊँगा। | I will pray and then come. (a man speaking)
= وضو کر کے آئیے۔ | wuzu kar ke aaiye | वुज़ू कर के आइए। | Please do wudu and come.
= وہ کھانا کھا کر سو گیا۔ | woh khaana kha kar so gaya | वह खाना खा कर सो गया। | He ate and fell asleep.
= یہ سن کر میں خوش ہوا۔ | yeh sun kar main khush hua | यह सुन कर मैं ख़ुश हुआ। | I was happy to hear this. (a man speaking)
? گھر ___ آرام کرو۔ | Go home and rest. | جا کر | جانا کر | جاتا کر | Use the bare verb before کر.
? کام کر ___ آؤ۔ | Finish the work and come. | کے | کر | کا | After کرنا itself, کر becomes کے.
? وہ ہاتھ ___ کھاتا ہے۔ | He washes his hands and eats. | دھو کر | دھونا کر | دھوتا | Bare verb دھو + کر.
+ وہ کتاب لے کر آیا۔ | woh kitaab le kar aaya | वह किताब ले कर आया। | He came with a book.
+ گھر جا کر کھانا کھاؤ۔ | ghar ja kar khaana khaao | घर जा कर खाना खाओ। | Go home and eat.
> وہ نماز پڑھ کر گیا۔ | woh namaaz parh kar gaya | वह नमाज़ पढ़ कर गया। | He prayed and then went.

# compound | Two verbs together | مرکب افعال
Everyday Urdu adds a second verb to show how an action ends. The first is bare; the second takes the ending.
جانا shows it is complete: سو گیا (fell asleep), آ گیا (has arrived). لینا shows it is for yourself: پڑھ لیا (I have read it). دینا shows it is for someone else: بتا دیا (told them).
With جانا there is no نے. With لینا and دینا there is: میں نے کھا لیا.
Do not use these pairs with نہیں in the simple past: میں نے نہیں کھایا.
= ٹرین آ گئی۔ | train aa gayi | ट्रेन आ गई। | The train has arrived.
= میں نے کھانا کھا لیا۔ | main ne khaana kha liya | मैं ने खाना खा लिया। | I have eaten.
= اس نے مجھے بتا دیا۔ | us ne mujhe bata diya | उस ने मुझे बता दिया। | He told me.
= بچہ سو گیا۔ | bachcha so gaya | बच्चा सो गया। | The child fell asleep.
? میں نے سبق پڑھ ___۔ | I have read the lesson. | لیا | گیا | لینا | You read it for yourself: لیا. With نے, گیا is not possible.
? وہ گھر آ ___۔ | He has come home. | گیا | دیا | لیا | آنا goes with جانا.
? اس ___ دروازہ کھول دیا۔ | He opened the door. | نے | کو | سے | دینا takes نے in the past.
+ مہمان گھر آ گئے۔ | mehmaan ghar aa gaye | मेहमान घर आ गए। | The guests have come home.
+ میں نے خط لکھ دیا۔ | main ne khat likh diya | मैं ने ख़त लिख दिया। | I have written the letter.
> وہ سو گیا۔ | woh so gaya | वह सो गया। | He fell asleep.

# agar | If … then | اگر … تو
اگر (if) starts the first part and تو (then) starts the second. You may drop اگر, but keep تو.
A possible condition uses the future or the short form: اگر وہ آئے تو میں جاؤں گا (if he comes, I will go).
An unreal one uses تا in both parts, without ہے: اگر میں امیر ہوتا تو مدد کرتا (if I were rich, I would help).
= اگر وقت ملا تو آؤں گا۔ | agar waqt mila to aaoonga | अगर वक़्त मिला तो आऊँगा। | If I get time, I will come. (a man speaking)
= اگر بارش ہوئی تو ہم نہیں جائیں گے۔ | agar baarish hui to ham nahin jaayenge | अगर बारिश हुई तो हम नहीं जाएँगे। | If it rains, we will not go.
= اگر آپ چاہیں تو بیٹھیے۔ | agar aap chaahein to baithiye | अगर आप चाहें तो बैठिए। | Please sit, if you like.
= اگر میں وہاں ہوتا تو مدد کرتا۔ | agar main wahan hota to madad karta | अगर मैं वहाँ होता तो मदद करता। | If I had been there, I would have helped. (a man speaking)
? ___ وہ آئے تو مجھے بتائیے۔ | If he comes, please tell me. | اگر | تو | کیا | “If” is اگر.
? اگر آپ پڑھیں ___ سیکھیں گے۔ | If you study, you will learn. | تو | پھر بھی | کہ | The second part starts with تو.
? اگر میں امیر ہوتا تو مدد ___۔ | If I were rich, I would help. (a man speaking) | کرتا | کروں گا | کیا | An unreal condition uses تا in both parts.
+ اگر وہ آئے تو بتائیے۔ | agar woh aaye to bataaiye | अगर वह आए तो बताइए। | If he comes, please tell me.
+ اگر بھوک ہے تو کھاؤ۔ | agar bhook hai to khaao | अगर भूख है तो खाओ। | If you are hungry, eat.
> اگر آپ آئیں تو اچھا ہوگا۔ | agar aap aayein to achha hoga | अगर आप आएँ तो अच्छा होगा। | If you come, it will be good.

# jo | The one who: جو … وہ | اسمِ موصول
جو is like الذي, but it does not change for gender. The part with جو usually comes first, and وہ picks it up: جو پڑھتا ہے وہ سیکھتا ہے (he who studies learns).
Before کو، نے، کا، سے, the word جو becomes جس (one) or جن (many): جس نے (the one who did), جن کو (those to whom).
The same pattern gives جب … تب or تو (when), جہاں … وہاں (where), جیسا … ویسا (as).
= جو کتاب میز پر ہے وہ میری ہے۔ | jo kitaab mez par hai woh meri hai | जो किताब मेज़ पर है वह मेरी है। | The book that is on the table is mine.
= جس نے صبر کیا وہ کامیاب ہوا۔ | jis ne sabr kiya woh kaamyaab hua | जिस ने सब्र किया वह कामयाब हुआ। | He who was patient succeeded.
= جب استاد آئے تو سب کھڑے ہوئے۔ | jab ustaad aaye to sab khare hue | जब उस्ताद आए तो सब खड़े हुए। | When the teacher came, everyone stood up.
= جہاں علم ہے وہاں روشنی ہے۔ | jahan ilm hai wahan roshni hai | जहाँ इल्म है वहाँ रोशनी है। | Where there is knowledge, there is light.
? ___ محنت کرتا ہے وہ سیکھتا ہے۔ | He who works hard learns. | جو | کون | جس | With no کو or نے after it, جو stays جو.
? ___ نے یہ لکھا وہ عالم ہے۔ | The one who wrote this is a scholar. | جس | جو | کس | Before نے, جو becomes جس.
? ___ میں آیا تو وہ سو رہا تھا۔ | When I came, he was sleeping. | جب | کب | جہاں | کب asks a question. جب joins two parts.
+ جو سچ بولتا ہے وہ اچھا ہے۔ | jo sach bolta hai woh achha hai | जो सच बोलता है वह अच्छा है। | He who speaks the truth is good. | وہ اچھا ہے جو سچ بولتا ہے
+ جب وہ آیا تو میں پڑھ رہا تھا۔ | jab woh aaya to main parh raha tha | जब वह आया तो मैं पढ़ रहा था। | When he came, I was reading.
> جو پڑھتا ہے وہ سیکھتا ہے۔ | jo parhta hai woh seekhta hai | जो पढ़ता है वह सीखता है। | He who studies learns.

# izafat | Joined words from Persian and Arabic | اضافت اور عربی جمع
In religious and formal Urdu, two words are joined by a short “e” sound: طالبِ علم (taalib-e-ilm, seeker of knowledge). The order is the Arabic one: the thing owned comes first.
The zer is usually not written, so you must know it. After ہ it is written ۂ, as in مدرسۂ نسواں (girls’ madrasa). After ا or و it is ئے, as in دعائے خیر (a prayer for good).
“And” inside such pairs is o: علم و عمل (ilm-o-amal, knowledge and action).
Many Arabic plurals are used as they are: علماء، کتب، مساجد، مسائل. They take plural verbs.
= وہ طالبِ علم ہیں۔ | woh taalib-e-ilm hain | वह तालिब-ए-इल्म हैं। | They are students.
= علماء نے یہ فرمایا ہے۔ | ulama ne yeh farmaaya hai | उलमा ने यह फ़रमाया है। | The scholars have said this.
= یہ مسائل مشکل ہیں۔ | yeh masaail mushkil hain | यह मसाइल मुश्किल हैं। | These rulings are difficult.
= دعائے خیر کیجیے۔ | dua-e-khair keejiye | दुआ-ए-ख़ैर कीजिए। | Please make a good dua.
? ___ نماز ہو گیا۔ | The time of prayer has come. | وقتِ | نمازِ | وقت کا | The thing owned comes first with a zer: وقتِ نماز.
? علم ___ عمل | knowledge and action | و | اور کی | کا | Inside a fixed pair, “and” is و, said as o.
? یہ علماء ___۔ | These are scholars. | ہیں | ہے | ہوں | علماء is the Arabic plural of عالم, so ہیں.
+ یہ مسائل آسان ہیں۔ | yeh masaail aasaan hain | यह मसाइल आसान हैं। | These rulings are easy.
+ علماء مسجد میں ہیں۔ | ulama masjid mein hain | उलमा मस्जिद में हैं। | The scholars are in the mosque.
> وہ طالبِ علم ہے۔ | woh taalib-e-ilm hai | वह तालिब-ए-इल्म है। | He is a student.
`;

const cells = s => s.split('|').map(x => x.trim());
const sentence = s => { const [ur, roman, hi, en, alt] = cells(s); return { ur, roman, hi, en, alt: alt ? alt.split(';').map(x => x.trim()) : [] }; };
export const TOPICS = RAW.trim().split(/\n\s*\n(?=# )/).map((block, i) => {
    const lines = block.trim().split('\n').map(l => l.trim()).filter(Boolean);
    const [id, title, urTitle] = cells(lines[0].slice(1));
    const t = { id, n: i + 1, title, urTitle, notes: [], examples: [], exercises: [] };
    for (const l of lines.slice(1)) {
        const body = l.slice(1).trim();
        if (l[0] === '=') t.examples.push(sentence(body));
        else if (l[0] === '+') t.exercises.push({ kind: 'order', ...sentence(body) });
        else if (l[0] === '>') t.exercises.push({ kind: 'write', ...sentence(body) });
        else if (l[0] === '?') { const c = cells(body); t.exercises.push({ kind: 'choose', gap: c[0], en: c[1], right: c[2], wrong: c.slice(3, -1), why: c[c.length - 1] }); }
        else t.notes.push(l);
    }
    return t;
});
