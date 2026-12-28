/**
 * Hindi and Marathi for everything laborers and contractors see. The English text
 * is the key. Loaded in <head>, before any script that shows text.
 */
const LANGUAGES = { en: 'English', hi: 'हिन्दी', mr: 'मराठी' };

// English: [Hindi, Marathi]
const TRANSLATIONS = {
  // Menu
  'Language': ['भाषा', 'भाषा'],
  'Home': ['होम', 'होम'],
  'Upload bill': ['बिल भेजें', 'बिल पाठवा'],
  'My bills': ['मेरे बिल', 'माझी बिले'],
  'Transactions': ['लेन-देन', 'व्यवहार'],
  'Money': ['पैसे', 'पैसे'],
  'Review bills': ['बिल जाँचें', 'बिले तपासा'],
  'Review': ['जाँचें', 'तपासा'],
  'My laborers': ['मेरे मजदूर', 'माझे कामगार'],
  'Laborers': ['मजदूर', 'कामगार'],
  'Contractor': ['ठेकेदार', 'ठेकेदार'],
  'Laborer': ['मजदूर', 'कामगार'],
  'Light mode': ['लाइट मोड', 'लाइट मोड'],
  'Dark mode': ['डार्क मोड', 'डार्क मोड'],
  'Change password': ['पासवर्ड बदलें', 'पासवर्ड बदला'],
  'Sign out': ['साइन आउट', 'साइन आउट'],

  // Sign-in and password
  'Sign in': ['साइन इन करें', 'साइन इन करा'],
  'Signing in...': ['साइन इन हो रहा है...', 'साइन इन होत आहे...'],
  'Username': ['यूज़रनेम', 'यूजरनेम'],
  'Password': ['पासवर्ड', 'पासवर्ड'],
  'Show': ['दिखाएँ', 'दाखवा'],
  'Hide': ['छिपाएँ', 'लपवा'],
  'No account, or forgot your password? Ask your company admin.': ['खाता नहीं है या पासवर्ड भूल गए? कंपनी एडमिन से पूछें।', 'खाते नाही किंवा पासवर्ड विसरलात? कंपनी अॅडमिनला विचारा.'],
  'Please enter both username and password': ['यूज़रनेम और पासवर्ड दोनों भरें', 'यूजरनेम आणि पासवर्ड दोन्ही भरा'],
  'Invalid username or password': ['यूज़रनेम या पासवर्ड गलत है', 'यूजरनेम किंवा पासवर्ड चुकीचा आहे'],
  'Too many wrong passwords. Wait 15 minutes, or ask your admin to reset your password.': ['बहुत बार गलत पासवर्ड डाला गया। 15 मिनट रुकें, या एडमिन से पासवर्ड रीसेट करवाएँ।', 'खूप वेळा चुकीचा पासवर्ड टाकला. 15 मिनिटे थांबा, किंवा अॅडमिनकडून पासवर्ड रीसेट करून घ्या.'],
  'Create your password': ['अपना पासवर्ड बनाएँ', 'तुमचा पासवर्ड तयार करा'],
  "Choose a password only you know. You'll use it the next time you sign in.": ['ऐसा पासवर्ड चुनें जो सिर्फ़ आपको पता हो। अगली बार साइन इन करते समय यही काम आएगा।', 'फक्त तुम्हाला माहीत असेल असा पासवर्ड निवडा. पुढच्या वेळी साइन इन करताना तोच वापरा.'],
  'Change your password': ['अपना पासवर्ड बदलें', 'तुमचा पासवर्ड बदला'],
  'Your other phones and computers will be signed out.': ['आपके दूसरे फ़ोन और कंप्यूटर साइन आउट हो जाएँगे।', 'तुमचे इतर फोन आणि कॉम्प्युटर साइन आउट होतील.'],
  'Current password': ['अभी का पासवर्ड', 'सध्याचा पासवर्ड'],
  'New password (8 or more characters)': ['नया पासवर्ड (कम से कम 8 अक्षर)', 'नवीन पासवर्ड (किमान 8 अक्षरे)'],
  'Save password': ['पासवर्ड सेव करें', 'पासवर्ड सेव्ह करा'],
  'Saving...': ['सेव हो रहा है...', 'सेव्ह होत आहे...'],
  'Go back without changing': ['बिना बदले वापस जाएँ', 'न बदलता मागे जा'],
  'Use at least 8 characters': ['कम से कम 8 अक्षर रखें', 'किमान 8 अक्षरे वापरा'],
  'Password must be 8 to 72 characters': ['पासवर्ड 8 से 72 अक्षरों का होना चाहिए', 'पासवर्ड 8 ते 72 अक्षरांचा असावा'],
  'Current password is wrong': ['अभी का पासवर्ड गलत है', 'सध्याचा पासवर्ड चुकीचा आहे'],
  'Choose a different password from the one you have now': ['अभी वाले से अलग पासवर्ड चुनें', 'सध्याच्या पासवर्डपेक्षा वेगळा पासवर्ड निवडा'],

  // Home
  'Welcome, {name}': ['नमस्ते, {name}', 'नमस्कार, {name}'],
  'Your contractor: {name}': ['आपके ठेकेदार: {name}', 'तुमचे ठेकेदार: {name}'],
  'not set': ['तय नहीं', 'ठरलेले नाही'],
  'Upload a bill': ['बिल भेजें', 'बिल पाठवा'],
  'Owed to you': ['आपके बाकी पैसे', 'तुमचे येणे बाकी'],
  'Waiting': ['इंतज़ार में', 'प्रतीक्षेत'],
  'Approved': ['मंज़ूर', 'मंजूर'],
  'Total bills': ['कुल बिल', 'एकूण बिले'],
  'To review': ['जाँचना बाकी', 'तपासणे बाकी'],
  'Approved today': ['आज मंज़ूर', 'आज मंजूर'],
  'Rejected by you': ['आपने नामंज़ूर किए', 'तुम्ही नामंजूर केलेली'],
  'Active laborers': ['चालू मजदूर', 'सध्याचे कामगार'],
  'Loading...': ['लोड हो रहा है...', 'लोड होत आहे...'],
  'This page could not be loaded': ['यह पेज नहीं खुल सका', 'हे पान उघडता आले नाही'],
  'Try again': ['फिर कोशिश करें', 'पुन्हा प्रयत्न करा'],
  'No connection. Check your internet and try again.': ['इंटरनेट नहीं है। कनेक्शन देखकर फिर कोशिश करें।', 'इंटरनेट नाही. कनेक्शन तपासून पुन्हा प्रयत्न करा.'],
  'Something went wrong. Please try again.': ['कुछ गड़बड़ हो गई। फिर कोशिश करें।', 'काहीतरी चूक झाली. पुन्हा प्रयत्न करा.'],

  // Sending a bill
  'Your contractor gets it as soon as you send it': ['भेजते ही आपके ठेकेदार को मिल जाएगा', 'पाठवताच तुमच्या ठेकेदाराला मिळेल'],
  'Sending {bill} again. It was rejected: {reason}': ['{bill} फिर से भेज रहे हैं। यह नामंज़ूर हुआ था: {reason}', '{bill} पुन्हा पाठवत आहात. ते नामंजूर झाले होते: {reason}'],
  'The photo could not be loaded. Close it and try again.': ['फ़ोटो नहीं खुल सकी। इसे बंद करके फिर से कोशिश करें।', 'फोटो उघडता आला नाही. तो बंद करून पुन्हा प्रयत्न करा.'],
  'Bill photo': ['बिल की फ़ोटो', 'बिलाचा फोटो'],
  'Take photo': ['फ़ोटो लें', 'फोटो काढा'],
  'Choose from gallery': ['गैलरी से चुनें', 'गॅलरीतून निवडा'],
  'Keep the whole bill in the photo, with the amount easy to read.': ['पूरा बिल फ़ोटो में आए और रकम साफ़ दिखे।', 'पूर्ण बिल फोटोत यावे आणि रक्कम स्पष्ट दिसावी.'],
  'Change photo': ['फ़ोटो बदलें', 'फोटो बदला'],
  'Amount (₹)': ['रकम (₹)', 'रक्कम (₹)'],
  'What was it for? (optional)': ['किस चीज़ के लिए? (ज़रूरी नहीं)', 'कशासाठी? (ऐच्छिक)'],
  'Send bill': ['बिल भेजें', 'बिल पाठवा'],
  'Sending...': ['भेज रहे हैं...', 'पाठवत आहे...'],
  'Please select an image file': ['कृपया फ़ोटो चुनें', 'कृपया फोटो निवडा'],
  'This photo could not be opened. Please try another one.': ['यह फ़ोटो नहीं खुली। दूसरी फ़ोटो लें।', 'हा फोटो उघडला नाही. दुसरा फोटो घ्या.'],
  'Add a photo of the bill first': ['पहले बिल की फ़ोटो लगाएँ', 'आधी बिलाचा फोटो जोडा'],
  'Enter the amount on the bill': ['बिल पर लिखी रकम भरें', 'बिलावरील रक्कम भरा'],
  '{bill} sent to your contractor': ['{bill} आपके ठेकेदार को भेज दिया', '{bill} तुमच्या ठेकेदाराला पाठवले'],
  'Valid amount is required': ['सही रकम भरें', 'योग्य रक्कम भरा'],
  'Photo is too large': ['फ़ोटो बहुत बड़ी है', 'फोटो खूप मोठा आहे'],
  'Bill could not be sent. Please try again.': ['बिल नहीं भेजा जा सका। फिर कोशिश करें।', 'बिल पाठवता आले नाही. पुन्हा प्रयत्न करा.'],
  'You are not assigned to a contractor': ['आपके लिए कोई ठेकेदार तय नहीं है', 'तुमच्यासाठी ठेकेदार ठरलेला नाही'],

  // Bill lists
  'Bills': ['बिल', 'बिले'],
  'All bills you have submitted': ['आपके भेजे हुए सभी बिल', 'तुम्ही पाठवलेली सर्व बिले'],
  'Bills to review': ['जाँचने के लिए बिल', 'तपासायची बिले'],
  'Sent by your laborers': ['आपके मजदूरों ने भेजे', 'तुमच्या कामगारांनी पाठवलेली'],
  'No bills yet': ['अभी कोई बिल नहीं', 'अजून बिले नाहीत'],
  'Tap Upload bill to send your first one': ['पहला बिल भेजने के लिए "बिल भेजें" दबाएँ', 'पहिले बिल पाठवण्यासाठी "बिल पाठवा" दाबा'],
  'Nothing is waiting for you': ['आपके लिए कुछ बाकी नहीं है', 'तुमच्यासाठी काही बाकी नाही'],
  'Bill': ['बिल', 'बिल'],
  'For': ['किसलिए', 'कशासाठी'],
  'Photo': ['फ़ोटो', 'फोटो'],
  'Amount': ['रकम', 'रक्कम'],
  'Status': ['स्थिति', 'स्थिती'],
  'Actions': ['काम', 'कृती'],
  'No description': ['कुछ नहीं लिखा', 'काही लिहिलेले नाही'],
  'View photo': ['फ़ोटो देखें', 'फोटो पहा'],
  'Photo deleted': ['फ़ोटो हटाई गई', 'फोटो काढून टाकला'],
  'Close': ['बंद करें', 'बंद करा'],
  'Send again': ['फिर से भेजें', 'पुन्हा पाठवा'],
  'Draft': ['ड्राफ़्ट', 'मसुदा'],
  'With contractor': ['ठेकेदार के पास', 'ठेकेदाराकडे'],
  'With company head': ['कंपनी प्रमुख के पास', 'कंपनी प्रमुखांकडे'],
  'Rejected by contractor': ['ठेकेदार ने नामंज़ूर किया', 'ठेकेदाराने नामंजूर केले'],
  'Rejected by company head': ['कंपनी प्रमुख ने नामंज़ूर किया', 'कंपनी प्रमुखांनी नामंजूर केले'],
  'Cancelled': ['रद्द', 'रद्द'],

  // Reviewing
  'Approve': ['मंज़ूर करें', 'मंजूर करा'],
  'Reject': ['नामंज़ूर करें', 'नामंजूर करा'],
  'Bill approved': ['बिल मंज़ूर', 'बिल मंजूर'],
  'Bill rejected': ['बिल नामंज़ूर', 'बिल नामंजूर'],
  'Reject bill': ['बिल नामंज़ूर करें', 'बिल नामंजूर करा'],
  'Why are you rejecting this bill?': ['यह बिल क्यों नामंज़ूर कर रहे हैं?', 'हे बिल का नामंजूर करत आहात?'],
  'Please select a rejection reason': ['कारण चुनें', 'कारण निवडा'],
  'Cancel': ['रहने दें', 'राहू द्या'],
  'Wrong Amount': ['रकम गलत है', 'रक्कम चुकीची आहे'],
  'Blurry Bill': ['बिल धुंधला है', 'बिल अस्पष्ट आहे'],
  'Duplicate Bill': ['यह बिल पहले आ चुका है', 'हे बिल आधीच आले आहे'],
  'Invalid Expense': ['यह खर्च मान्य नहीं है', 'हा खर्च मान्य नाही'],
  'Other': ['कोई और कारण', 'इतर कारण'],
  'This bill is not waiting for your review': ['इस बिल की जाँच हो चुकी है', 'या बिलाची तपासणी झाली आहे'],

  // Laborers and money
  'Laborers assigned to you': ['आपके साथ काम करने वाले मजदूर', 'तुमच्याकडे काम करणारे कामगार'],
  'No laborers yet': ['अभी कोई मजदूर नहीं', 'अजून कामगार नाहीत'],
  'ID': ['आईडी', 'आयडी'],
  'Name': ['नाम', 'नाव'],
  'Owed': ['बाकी पैसे', 'देणे बाकी'],
  'Approved bills and payments': ['मंज़ूर बिल और भुगतान', 'मंजूर बिले आणि दिलेले पैसे'],
  'Only the latest {count} are shown': ['सिर्फ़ सबसे नए {count} दिख रहे हैं', 'फक्त सर्वात नवीन {count} दिसत आहेत'],
  'No transactions yet': ['अभी कोई लेन-देन नहीं', 'अजून व्यवहार नाहीत'],
  'They appear when a bill is approved or paid': ['बिल मंज़ूर होने या पैसे मिलने पर यहाँ दिखेंगे', 'बिल मंजूर झाल्यावर किंवा पैसे मिळाल्यावर इथे दिसतील'],
  'Date': ['तारीख', 'तारीख'],
  'Type': ['क्या हुआ', 'काय झाले'],
  'Note': ['नोट', 'नोंद'],
  'Paid': ['भुगतान हुआ', 'पैसे दिले'],
};

const language = (() => {
  // Storage can be blocked, for example in private browsing
  let saved = null;
  try { saved = localStorage.getItem('cashflow-language'); } catch { /* use the phone's language */ }
  const wanted = saved || navigator.language.slice(0, 2);
  return LANGUAGES[wanted] ? wanted : 'en';
})();

// Dates in the chosen language, always with the digits 0 to 9
const LOCALE = `${language}-IN-u-nu-latn`;

document.documentElement.lang = language;

// Text without a translation stays in English
function t(text, values = {}) {
  const translated = language === 'en' ? text : TRANSLATIONS[text]?.[language === 'hi' ? 0 : 1] || text;
  return translated.replace(/\{(\w+)\}/g, (_, name) => values[name]);
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-t]').forEach(el => { el.textContent = t(el.textContent.trim()); });
  document.querySelectorAll('[data-language]').forEach(select => {
    select.setAttribute('aria-label', t('Language'));
    select.innerHTML = Object.entries(LANGUAGES).map(([code, name]) => `<option value="${code}" lang="${code}">${name}</option>`).join('');
    select.value = language;
    select.addEventListener('change', () => {
      try { localStorage.setItem('cashflow-language', select.value); } catch { /* can't be remembered */ }
      window.location.reload();
    });
  });
});
