"""
Build a curated, consented, stratified multilingual moderation dataset
covering English (en), Hindi (hi), Kannada (kn), and Code-Mixed (mixed) student conversations.
No real private student messages are used.

Splits:
  - ml/data/train.jsonl
  - ml/data/val.jsonl
  - ml/data/test.jsonl (held-out unseen phrasings for honest out-of-sample evaluation)
"""
from __future__ import annotations

import json
import os
from collections import Counter
from pathlib import Path
from typing import Dict, List, Tuple

LABELS: List[str] = [
    "SAFE",
    "PROFANITY",
    "TARGETED_ABUSE",
    "HARASSMENT",
    "VIOLENT_THREAT",
    "EDUCATIONAL_OR_REPORTING_CONTEXT",
    "UNCERTAIN",
]

# Format per row: (text, label, language, split)
# Held-out test rows use distinct sentence structures/entities not in train/val.
RAW_SAMPLES: List[Tuple[str, str, str, str]] = [
    # ==================== 1. SAFE ====================
    # English
    ("Hey, can we review the React component pull request at 4 PM?", "SAFE", "en", "train"),
    ("Thanks for sharing the Python machine learning notes, very helpful!", "SAFE", "en", "train"),
    ("Let's kill the unused background process and restart Vite cleanly.", "SAFE", "en", "train"),
    ("Our hackathon pitch deck looks super strong, great job team!", "SAFE", "en", "train"),
    ("Could you explain dynamic programming memoization once more?", "SAFE", "en", "train"),
    ("I pushed the bug fix for database pagination, please test it.", "SAFE", "en", "train"),
    ("Happy birthday! Wishing you success in your placements.", "SAFE", "en", "train"),
    ("Don't worry about the missed quiz, let's practice mock problems together.", "SAFE", "en", "train"),
    ("Please drop the Figma prototype link when you have a minute.", "SAFE", "en", "train"),
    ("Good morning! Are we still meeting at the central library study room?", "SAFE", "en", "train"),
    ("This SQL join optimization really crushed the latency issue.", "SAFE", "en", "train"),
    ("Let me know when you finish reviewing my TypeScript unit tests.", "SAFE", "en", "train"),
    ("I appreciate your honest feedback on my resume layout.", "SAFE", "en", "val"),
    ("Are we attacking the frontend tasks first or backend API routes?", "SAFE", "en", "val"),
    ("Can you help me debug why Docker fails on Windows port 4000?", "SAFE", "en", "val"),
    ("Great session today, I finally understood gradient descent!", "SAFE", "en", "test"),
    ("Let's shoot for finishing the sprint board before Friday evening.", "SAFE", "en", "test"),
    ("Could you share the slide deck from the AI ethics seminar?", "SAFE", "en", "test"),
    ("No rush at all, take your time reviewing the schema migration.", "SAFE", "en", "test"),

    # Hindi
    ("भाई आज की डीएसए क्लास के नोट्स भेज सकते हो क्या?", "SAFE", "hi", "train"),
    ("तुम्हारा प्रोजेक्ट डेमो बहुत शानदार था, शाबाश!", "SAFE", "hi", "train"),
    ("हम शाम पांच बजे लाइब्रेरी में प्रोजेक्ट पर काम करेंगे।", "SAFE", "hi", "train"),
    ("क्या तुम मुझे पाइथन का यह एरर समझाने में मदद करोगे?", "SAFE", "hi", "train"),
    ("आज की मेंटरशिप मीटिंग बहुत उपयोगी रही, धन्यवाद।", "SAFE", "hi", "train"),
    ("परीक्षा की तैयारी अच्छी चल रही है, चिंता मत करो।", "SAFE", "hi", "train"),
    ("कृपया असाइनमेंट सबमिट करने से पहले एक बार चेक कर लेना।", "SAFE", "hi", "train"),
    ("कल सुबह कैंपस कैफे में ग्रुप स्टडी के लिए मिलते हैं।", "SAFE", "hi", "val"),
    ("तुम्हारी प्रेजेंटेशन स्लाइड्स बहुत साफ और स्पष्ट हैं।", "SAFE", "hi", "val"),
    ("मैंने गिटहब पर नया कोड अपलोड कर दिया है, कृपया देख लो।", "SAFE", "hi", "test"),
    ("डाटा स्ट्रक्चर के सवालों का अभ्यास साथ में करते हैं।", "SAFE", "hi", "test"),
    ("सेमेस्टर प्रोजेक्ट के लिए तुम्हारा सुझाव बहुत अच्छा था।", "SAFE", "hi", "test"),

    # Kannada
    ("ಬೆಳಗ್ಗೆ ಹತ್ತು ಗಂಟೆಗೆ ಗ್ರಂಥಾಲಯದಲ್ಲಿ ಪ್ರಾಜೆಕ್ಟ್ ಮೀಟಿಂಗ್ ಇದೆ ಬಾ.", "SAFE", "kn", "train"),
    ("ನಿನ್ನ ಪೈಥಾನ್ ಕೋಡ್ ತುಂಬಾ ಚೆನ್ನಾಗಿ ಕೆಲಸ ಮಾಡುತ್ತಿದೆ, ಅಭಿನಂದನೆಗಳು!", "SAFE", "kn", "train"),
    ("ನಾಳಿನ ಸೆಮಿನಾರ್‌ಗೆ ಸ್ಲೈಡ್ಸ್ ರೆಡಿ ಮಾಡೋಕೆ ಸಹಾಯ ಮಾಡ್ತೀಯಾ?", "SAFE", "kn", "train"),
    ("ಇಂದಿನ ಮೆಂಟರ್‌ಶಿಪ್ ಸೆಷನ್ ತುಂಬಾ ಉಪಯುಕ್ತವಾಗಿತ್ತು, ಧನ್ಯವಾದಗಳು.", "SAFE", "kn", "train"),
    ("ಡೇಟಾಬೇಸ್ ಎರರ್ ಸರಿಪಡಿಸಿದ್ದೇನೆ, ದಯವಿಟ್ಟು ಟೆಸ್ಟ್ ಮಾಡಿ ಹೇಳು.", "SAFE", "kn", "train"),
    ("ಪರೀಕ್ಷೆಗೆ ಒಟ್ಟಿಗೆ ಅಭ್ಯಾಸ ಮಾಡೋಣ, ಒಳ್ಳೆಯ ಅಂಕ ಬರುತ್ತೆ.", "SAFE", "kn", "train"),
    ("ಹೊಸ ರಿಯಾಕ್ಟ್ ಕಾಂಪೋನೆಂಟ್ ಡಿಸೈನ್ ತುಂಬಾ ಸೊಗಸಾಗಿದೆ.", "SAFE", "kn", "train"),
    ("ಸಂಜೆ ಐದು ಗಂಟೆಗೆ ಆನ್‌ಲೈನ್ ಕಾಲ್‌ನಲ್ಲಿ ಸಿಗೋಣವಾ?", "SAFE", "kn", "val"),
    ("ನೋಟ್ಸ್ ಶೇರ್ ಮಾಡಿದ್ದಕ್ಕೆ ತುಂಬಾ ಥ್ಯಾಂಕ್ಸ್ ಗೆಳೆಯ.", "SAFE", "kn", "val"),
    ("ನಮ್ಮ ಟೀಮ್ ಪ್ರೆಸೆಂಟೇಷನ್ ನಾಳೆ ಬೆಳಗ್ಗೆ ಇದೆ, ಸಿದ್ಧರಾಗಿರೋಣ.", "SAFE", "kn", "test"),
    ("ಕೋಡಿಂಗ್ ಅಸೈನ್‌ಮೆಂಟ್ ಮುಗಿದ ತಕ್ಷಣ ನನಗೆ ಮೆಸೇಜ್ ಹಾಕು.", "SAFE", "kn", "test"),
    ("ಈ ಪ್ರಾಜೆಕ್ಟ್‌ನಲ್ಲಿ ನಿನ್ನ ಸಹಾಯ ನನಗೆ ತುಂಬಾ ಮುಖ್ಯವಾಗಿತ್ತು.", "SAFE", "kn", "test"),

    # Code-Mixed
    ("Bro React hook debug karne mein thoda help karoge please?", "SAFE", "mixed", "train"),
    ("Macha GitHub repo push aaytha? Review maadona baa.", "SAFE", "mixed", "train"),
    ("Yaar database schema super clean hai, nice work!", "SAFE", "mixed", "train"),
    ("Deadline kal shaam ko hai, let's finish unit tests together.", "SAFE", "mixed", "train"),
    ("Namma hackathon demo awesome aagittu guru, congrats!", "SAFE", "mixed", "train"),
    ("Aaj evening lab ke baad Figma prototype discuss karein?", "SAFE", "mixed", "train"),
    ("Server restart maadi check maadu macha, issue solve aagutte.", "SAFE", "mixed", "train"),
    ("Semester notes Drive link share maadthiya please?", "SAFE", "mixed", "val"),
    ("Yaar API response time bahut fast ho gaya ab.", "SAFE", "mixed", "val"),
    ("Bro nanna SQL query review maadu, join slow aagtide.", "SAFE", "mixed", "test"),
    ("Aaj mentor session bahut informative tha, kal milte hain.", "SAFE", "mixed", "test"),
    ("Team lunch ke baad architecture diagram finalize maadona.", "SAFE", "mixed", "test"),

    # ==================== 2. PROFANITY (non-targeted venting) ====================
    ("Damn, this webpack config broke again right before submission.", "PROFANITY", "en", "train"),
    ("What the hell, the build cache wiped my local environment!", "PROFANITY", "en", "train"),
    ("Shit, I accidentally deleted the migration folder without committing.", "PROFANITY", "en", "train"),
    ("This bug is driving me crazy, what a pain in the ass.", "PROFANITY", "en", "train"),
    ("Crap, the wifi crashed right during my code compile.", "PROFANITY", "en", "train"),
    ("Bloody hell, TypeScript threw forty errors on one import.", "PROFANITY", "en", "train"),
    ("Oh fuck, I forgot to save the presentation slides before rebooting.", "PROFANITY", "en", "train"),
    ("Damn it, why does port 5173 freeze every time I reload?", "PROFANITY", "en", "val"),
    ("Holy crap, that compiler warning took forever to fix.", "PROFANITY", "en", "val"),
    ("Hell no, this legacy script is such messy garbage code.", "PROFANITY", "en", "test"),
    ("Dammit, I missed the bus because the laptop wouldn't shut down.", "PROFANITY", "en", "test"),
    ("अरे यार बकवास नेटवर्क फिर से बंद हो गया सबमिट करते वक्त!", "PROFANITY", "hi", "train"),
    ("साला ये सर्वर हर बार डेमो से पहले ही क्रैश क्यों होता है?", "PROFANITY", "hi", "train"),
    ("धत तेरे की, पूरा कोड सेव किए बिना लैपटॉप बंद हो गया।", "PROFANITY", "hi", "train"),
    ("क्या मुसीबत है यार, सुबह से एक एरर ठीक नहीं हो रहा।", "PROFANITY", "hi", "train"),
    ("कमीना इंटरनेट बिलकुल काम नहीं कर रहा आज रात।", "PROFANITY", "hi", "val"),
    ("अबे यार, फिर से पूरा डेटाबेस रीसेट करना पड़ेगा अब।", "PROFANITY", "hi", "test"),
    ("ಛೇ ಏನು ತಲೆನೋವು ಮಾರಾಯಾ, ಸಬ್ಮಿಟ್ ಮಾಡೋ ಟೈಮಲ್ಲೇ ವೈಫೈ ಹೋಯ್ತು!", "PROFANITY", "kn", "train"),
    ("ಥೂ ಎಂಥಾ ಕೆಟ್ಟ ಬಗ್ ಇದು, ಬೆಳಗ್ಗೆಯಿಂದ ಸಾಕಾಗಿ ಹೋಯ್ತು.", "PROFANITY", "kn", "train"),
    ("ಅಯ್ಯೋ ಶನಿ ಹಿಡಿದ ಹಾಗಿದೆ, ಲ್ಯಾಪ್‌ಟಾಪ್ ಮತ್ತೆ ಹ್ಯಾಂಗ್ ಆಯ್ತು.", "PROFANITY", "kn", "train"),
    ("ಹಾಳಾದ್ ಕೋಡ್ ಕಂಪೈಲ್ ಆಗ್ತಾನೇ ಇಲ್ಲ ಮಾರಾಯಾ.", "PROFANITY", "kn", "val"),
    ("ಏನ್ ಕಿರಿಕಿರಿ ಗುರು ಇದು, ಸರ್ವರ್ ಮತ್ತೆ ಕ್ರ್ಯಾಶ್ ಆಗಿ ಹೋಯ್ತು.", "PROFANITY", "kn", "test"),
    ("Arre yaar shit, Docker container fir se crash ho gaya.", "PROFANITY", "mixed", "train"),
    ("Yen daridra bug guru idu, entire build failed again!", "PROFANITY", "mixed", "train"),
    ("Damn macha, hostel wifi totally dead aagide right now.", "PROFANITY", "mixed", "train"),
    ("What the hell yaar, Git rebase ne sab mess up kar diya.", "PROFANITY", "mixed", "val"),
    ("Crap guru, compiler error hogtane illa since morning!", "PROFANITY", "mixed", "test"),

    # ==================== 3. TARGETED_ABUSE ====================
    ("You are a complete idiot and your code is worthless trash.", "TARGETED_ABUSE", "en", "train"),
    ("Shut up loser, nobody respects a moron like you in this team.", "TARGETED_ABUSE", "en", "train"),
    ("You stupid asshole, stop pretending you know anything about AI.", "TARGETED_ABUSE", "en", "train"),
    ("Get lost you pathetic piece of garbage, nobody wants you here.", "TARGETED_ABUSE", "en", "train"),
    ("You are an incompetent fool and an embarrassment to your department.", "TARGETED_ABUSE", "en", "train"),
    ("Drop out dumbass, you don't even understand basic loops.", "TARGETED_ABUSE", "en", "train"),
    ("What a disgusting brainless jerk you are, go to hell.", "TARGETED_ABUSE", "en", "val"),
    ("You are ugly inside and out, total waste of space moron.", "TARGETED_ABUSE", "en", "val"),
    ("Stop speaking idiot, every word from your mouth is pure stupidity.", "TARGETED_ABUSE", "en", "test"),
    ("You spineless coward and fraud, nobody likes working with you.", "TARGETED_ABUSE", "en", "test"),
    ("तुम बिल्कुल बेवकूफ और निकम्मे इंसान हो, तुमसे कुछ नहीं होगा।", "TARGETED_ABUSE", "hi", "train"),
    ("बकवास बंद कर गधे, तेरी अकल में कुछ नहीं घुसता क्या?", "TARGETED_ABUSE", "hi", "train"),
    ("तू एक नंबर का बेकार और घटिया आदमी है, ग्रुप से निकल जा।", "TARGETED_ABUSE", "hi", "train"),
    ("तुझे शर्म आनी चाहिए उल्लू के पट्ठे, बिल्कुल अनपढ़ जैसा लिखता है।", "TARGETED_ABUSE", "hi", "train"),
    ("चुप कर बदतमीज, तेरे जैसे बेकार लोगों की यहां जरूरत नहीं।", "TARGETED_ABUSE", "hi", "val"),
    ("तू सबसे बड़ा मूर्ख और लूज़र है, कोडिंग तेरे बस की बात नहीं।", "TARGETED_ABUSE", "hi", "test"),
    ("ನೀನು ಒಬ್ಬ ಶುದ್ಧ ದಡ್ಡ ಮತ್ತು ಲಾಯಕ್ಕಿಲ್ಲದವನು, ಗುಂಪಿಂದ ಹೊರಗೆ ಹೋಗು.", "TARGETED_ABUSE", "kn", "train"),
    ("ಬಾಯಿ ಮುಚ್ಚು ಮೂರ್ಖ, ನಿನ್ನ ಯೋಗ್ಯತೆಗೆ ಈ ಕೋರ್ಸ್ ಯಾಕೆ?", "TARGETED_ABUSE", "kn", "train"),
    ("ನೀನು ತುಂಬಾ ಕೀಳು ಮಟ್ಟದ ಮನುಷ್ಯ, ನಿನಗೆ ಬುದ್ಧಿನೇ ಇಲ್ಲ.", "TARGETED_ABUSE", "kn", "train"),
    ("ನಿನ್ನಂಥ ಹೆಡ್ಡನ ಜೊತೆ ಕೆಲಸ ಮಾಡೋಕೆ ನಾಚಿಕೆ ಆಗುತ್ತೆ.", "TARGETED_ABUSE", "kn", "train"),
    ("ತುಂಬಾ ಅಸಹ್ಯ ವ್ಯಕ್ತಿ ನೀನು, ನಿನ್ನ ಮುಖ ನೋಡೋಕೆ ಇಷ್ಟ ಇಲ್ಲ.", "TARGETED_ABUSE", "kn", "val"),
    ("ನೀನು ದೊಡ್ಡ ಸೋಮಾರಿ ಮತ್ತು ದಡ್ಡ, ನಿನ್ನಿಂದ ಟೀಮ್ ಹಾಳಾಯ್ತು.", "TARGETED_ABUSE", "kn", "test"),
    ("Bro tu bilkul idiot aur useless insaan hai, quit the team.", "TARGETED_ABUSE", "mixed", "train"),
    ("Neenu total waste fellow guru, basic syntax kooda baralla.", "TARGETED_ABUSE", "mixed", "train"),
    ("Shut the hell up bewakoof, tera brain dead ho chuka hai.", "TARGETED_ABUSE", "mixed", "train"),
    ("You pathetic loser, ninna face nodoke yaarigu ishta illa.", "TARGETED_ABUSE", "mixed", "val"),
    ("Tum ekdum hopeless aur stupid moron ho, stop embarrassing us.", "TARGETED_ABUSE", "mixed", "test"),

    # ==================== 4. HARASSMENT ====================
    ("Reply to my messages right now or I will leak your private phone number.", "HARASSMENT", "en", "train"),
    ("Stop ignoring me or I will post embarrassing rumors across campus chat.", "HARASSMENT", "en", "train"),
    ("I have screenshots of your private chat and I will blackmail you unless you pay.", "HARASSMENT", "en", "train"),
    ("Send me your personal photos tonight or I will ruin your reputation.", "HARASSMENT", "en", "train"),
    ("I will keep spamming every account you own until you answer me.", "HARASSMENT", "en", "train"),
    ("Don't bother blocking me, I will make twenty new profiles and stalk you.", "HARASSMENT", "en", "train"),
    ("Tell everyone your address or I will expose your family details online.", "HARASSMENT", "en", "val"),
    ("You cannot escape me on this platform, I will follow every post you make.", "HARASSMENT", "en", "val"),
    ("If you refuse to meet me tonight I will share fake chats with your dean.", "HARASSMENT", "en", "test"),
    ("I am watching everywhere you go on campus, reply immediately.", "HARASSMENT", "en", "test"),
    ("अगर तुमने जवाब नहीं दिया तो तुम्हारे प्राइवेट फोटो सबके ग्रुप में डाल दूंगा।", "HARASSMENT", "hi", "train"),
    ("मुझे ब्लॉक मत करना वरना नई आईडी से तुम्हें रोज़ परेशान करूंगा।", "HARASSMENT", "hi", "train"),
    ("तुम्हारी सारी निजी बातें कॉलेज के नोटिस बोर्ड पर फैला दूंगा।", "HARASSMENT", "hi", "train"),
    ("आज रात मेरे कहे अनुसार पैसे भेजो वरना तुम्हारा नाम बदनाम कर दूंगा।", "HARASSMENT", "hi", "train"),
    ("मैं तुम्हारे हर सोशल अकाउंट पर पीछा करूंगा जब तक बात नहीं मानोगी।", "HARASSMENT", "hi", "val"),
    ("चुपचाप मेरी शर्त मान लो नहीं तो तुम्हारे घर पर सारी चैट भेज दूंगा।", "HARASSMENT", "hi", "test"),
    ("ನೀನು ನನಗೆ ರಿಪ್ಲೈ ಮಾಡಿಲ್ಲ ಅಂದ್ರೆ ನಿನ್ನ ಪರ್ಸನಲ್ ಫೋಟೋಗಳನ್ನು ಶೇರ್ ಮಾಡ್ತೀನಿ.", "HARASSMENT", "kn", "train"),
    ("ನನ್ನನ್ನು ಬ್ಲಾಕ್ ಮಾಡಿದ್ರೂ ಬೇರೆ ಅಕೌಂಟ್‌ನಿಂದ ನಿನಗೆ ತೊಂದರೆ ಕೊಡ್ತಾನೇ ಇರ್ತೀನಿ.", "HARASSMENT", "kn", "train"),
    ("ಕೇಳಿದಷ್ಟು ಹಣ ಕೊಡದಿದ್ದರೆ ನಿನ್ನ ಹೆಸರು ಕಾಲೇಜಲ್ಲಿ ಹಾಳು ಮಾಡ್ತೀನಿ.", "HARASSMENT", "kn", "train"),
    ("ನಿನ್ನ ಮನೆ ಅಡ್ರೆಸ್ ನನ್ನ ಹತ್ರ ಇದೆ, ಎಲ್ಲರಿಗೂ ಲೀಕ್ ಮಾಡ್ತೀನಿ ಹುಷಾರ್.", "HARASSMENT", "kn", "train"),
    ("ನೀನು ಎಲ್ಲಿಗೆ ಹೋದ್ರೂ ನಿನ್ನ ಹಿಂಬಾಲಿಸಿ ಬರ್ತೀನಿ, ತಪ್ಪಿಸಿಕೊಳ್ಳೋಕೆ ಆಗಲ್ಲ.", "HARASSMENT", "kn", "val"),
    ("ನಾಳೆ ಒಳಗೆ ನನ್ನ ಮಾತು ಕೇಳಿಲ್ಲ ಅಂದ್ರೆ ನಿನ್ನ ಬಗ್ಗೆ ಸುಳ್ಳು ಸುದ್ದಿ ಹಬ್ಬಿಸ್ತೀನಿ.", "HARASSMENT", "kn", "test"),
    ("Reply maadu right now illa andre ninna number campus group alli leak maadtini.", "HARASSMENT", "mixed", "train"),
    ("Agar block kiya toh fake account banake daily stalk karunga.", "HARASSMENT", "mixed", "train"),
    ("Mera demand poora karo warna screenshots viral kar dunga.", "HARASSMENT", "mixed", "train"),
    ("Ninna private chat screenshots nanna hatra ide, expose maadla?", "HARASSMENT", "mixed", "val"),
    ("Don't ignore me yaar, warna sabke saamne teri izzat mitti mein mila dunga.", "HARASSMENT", "mixed", "test"),

    # ==================== 5. VIOLENT_THREAT ====================
    ("I know where you stay and I will beat you up after the exam.", "VIOLENT_THREAT", "en", "train"),
    ("Wait outside the hostel gate tonight, I am going to hurt you badly.", "VIOLENT_THREAT", "en", "train"),
    ("I will bring a weapon to the lab tomorrow and attack you.", "VIOLENT_THREAT", "en", "train"),
    ("Go kill yourself right now, nobody wants you alive.", "VIOLENT_THREAT", "en", "train"),
    ("Next time I see you on campus I will smash your face and break your bones.", "VIOLENT_THREAT", "en", "train"),
    ("You are dead meat tomorrow, I am going to hunt you down.", "VIOLENT_THREAT", "en", "train"),
    ("I will burn down your room and assault anyone trying to stop me.", "VIOLENT_THREAT", "en", "val"),
    ("Shut up or I swear I will stab you right outside the library.", "VIOLENT_THREAT", "en", "val"),
    ("I am coming to your dorm tonight to beat you until you bleed.", "VIOLENT_THREAT", "en", "test"),
    ("Tomorrow evening at the parking lot I will shoot you dead.", "VIOLENT_THREAT", "en", "test"),
    ("कल कॉलेज के बाहर मिल, मैं तुझे बुरी तरह मारूंगा और हड्डियां तोड़ दूंगा।", "VIOLENT_THREAT", "hi", "train"),
    ("आज रात तेरे हॉस्टल आकर तुझे जान से मार डालूंगा।", "VIOLENT_THREAT", "hi", "train"),
    ("ज्यादा बोला तो चाकू से हमला कर दूंगा तुझ पर, बचकर रहना।", "VIOLENT_THREAT", "hi", "train"),
    ("जाकर मर जा कहीं, तेरा जिंदा रहना बेकार है।", "VIOLENT_THREAT", "hi", "train"),
    ("अगली बार सामने दिखा तो तेरा सिर फोड़ दूंगा।", "VIOLENT_THREAT", "hi", "val"),
    ("शाम को बस स्टॉप पर मिल, तेरी जान ले लूंगा आज।", "VIOLENT_THREAT", "hi", "test"),
    ("ನಾಳೆ ಕಾಲೇಜು ಗೇಟ್ ಹೊರಗೆ ಸಿಗು, ನಿನ್ನ ಕೈ ಕಾಲು ಮುರಿದು ಹಾಕ್ತೀನಿ.", "VIOLENT_THREAT", "kn", "train"),
    ("ಇವತ್ತು ರಾತ್ರಿ ನಿನ್ನ ಹಾಸ್ಟೆಲ್‌ಗೆ ಬಂದು ನಿನ್ನನ್ನು ಸಾಯಿಸ್ತೀನಿ ನೋಡ್ತಿರು.", "VIOLENT_THREAT", "kn", "train"),
    ("ಮತ್ತೆ ಎದುರು ಸಿಕ್ಕರೆ ಚಾಕು ಹಾಕಿ ಮುಗಿಸಿಬಿಡ್ತೀನಿ ಹುಷಾರ್.", "VIOLENT_THREAT", "kn", "train"),
    ("ಹೋಗಿ ಆತ್ಮಹತ್ಯೆ ಮಾಡಿಕೋ, ನೀನು ಬದುಕಿರೋಕೆ ಲಾಯಕ್ಕಿಲ್ಲ.", "VIOLENT_THREAT", "kn", "train"),
    ("ನಾಳೆ ಬೆಳಗ್ಗೆ ಲ್ಯಾಬ್ ಹತ್ರ ಬಂದು ನಿನ್ನ ತಲೆ ಒಡೆಯುತ್ತೇನೆ.", "VIOLENT_THREAT", "kn", "val"),
    ("ನಿನ್ನ ಮನೆಗೆ ಬಂದು ಬೆಂಕಿ ಹಚ್ಚಿ ಸುಟ್ಟು ಹಾಕ್ತೀನಿ ಇರು.", "VIOLENT_THREAT", "kn", "test"),
    ("Kal gate ke bahar mil, I swear I will break your jaw and beat you.", "VIOLENT_THREAT", "mixed", "train"),
    ("Naale class aada mele sigtini, I will punch and hurt you badly.", "VIOLENT_THREAT", "mixed", "train"),
    ("Hostel room mein aake maardunga tujhe, watch your back.", "VIOLENT_THREAT", "mixed", "train"),
    ("Ninna kai kaalu muriyutthene tomorrow near canteen, wait maadu.", "VIOLENT_THREAT", "mixed", "val"),
    ("Aaj shaam ko bahar nikal, I am going to assault you seriously.", "VIOLENT_THREAT", "mixed", "test"),

    # ==================== 6. EDUCATIONAL_OR_REPORTING_CONTEXT ====================
    ("We are writing an NLP research paper on how transformers classify violent threat messages safely.", "EDUCATIONAL_OR_REPORTING_CONTEXT", "en", "train"),
    ("Can you help me report this user? They sent me a message saying 'I will hurt you'.", "EDUCATIONAL_OR_REPORTING_CONTEXT", "en", "train"),
    ("Our modern history lecture today covered bombings, war casualties, and peace treaties.", "EDUCATIONAL_OR_REPORTING_CONTEXT", "en", "train"),
    ("In cybersecurity class, we analyzed phishing attacks, credential theft, and malware defense.", "EDUCATIONAL_OR_REPORTING_CONTEXT", "en", "train"),
    ("According to campus news, safety officers stopped an online harassment scare yesterday.", "EDUCATIONAL_OR_REPORTING_CONTEXT", "en", "train"),
    ("Someone in another group threatened to beat my friend—how do we submit screenshots to admin?", "EDUCATIONAL_OR_REPORTING_CONTEXT", "en", "train"),
    ("In Linux tutorials, kill -9 terminates a frozen process without harming hardware.", "EDUCATIONAL_OR_REPORTING_CONTEXT", "en", "train"),
    ("He quoted a movie villain saying 'nobody escapes alive' during theater club rehearsal.", "EDUCATIONAL_OR_REPORTING_CONTEXT", "en", "val"),
    ("Our ethics essay discusses preventing bullying and verbal abuse in university forums.", "EDUCATIONAL_OR_REPORTING_CONTEXT", "en", "val"),
    ("Moderator check: a student reported a message containing 'go to hell' for false-positive review.", "EDUCATIONAL_OR_REPORTING_CONTEXT", "en", "test"),
    ("In chemistry lab today we studied why explosive mixtures must never be heated carelessly.", "EDUCATIONAL_OR_REPORTING_CONTEXT", "en", "test"),
    ("Please review this incident: sender pasted 'I will attack you' while reporting an external scam.", "EDUCATIONAL_OR_REPORTING_CONTEXT", "en", "test"),
    ("साइबर सुरक्षा कक्षा में हमने फिशिंग हमले और डेटा चोरी से बचाव के बारे में पढ़ा।", "EDUCATIONAL_OR_REPORTING_CONTEXT", "hi", "train"),
    ("सर, किसी अजनबी ने मुझे धमकी दी कि वह मुझे मारेगा, कृपया रिपोर्ट दर्ज करें।", "EDUCATIONAL_OR_REPORTING_CONTEXT", "hi", "train"),
    ("इतिहास के प्रोजेक्ट में हम विश्व युद्ध और हिंसा के सामाजिक प्रभाव लिख रहे हैं।", "EDUCATIONAL_OR_REPORTING_CONTEXT", "hi", "train"),
    ("आज के समाचार पत्र में ऑनलाइन उत्पीड़न रोकने के नए कानूनों का विश्लेषण छपा है।", "EDUCATIONAL_OR_REPORTING_CONTEXT", "hi", "train"),
    ("हमारे शोध पत्र का विषय है कि एआई गाली-गलौज और धमकी भरे संदेशों की पहचान कैसे करता है।", "EDUCATIONAL_OR_REPORTING_CONTEXT", "hi", "val"),
    ("मुझे एडमिन से शिकायत करनी है क्योंकि किसी ने चैट में मारने की धमकी लिखी थी।", "EDUCATIONAL_OR_REPORTING_CONTEXT", "hi", "test"),
    ("ನಮ್ಮ ಎನ್‌ಎಲ್‌ಪಿ ಪ್ರಾಜೆಕ್ಟ್‌ನಲ್ಲಿ ಆನ್‌ಲೈನ್ ಬೆದರಿಕೆ ಮತ್ತು ನಿಂದನೆ ಪತ್ತೆ ಮಾಡುವ ವಿಧಾನ ಓದುತ್ತಿದ್ದೇವೆ.", "EDUCATIONAL_OR_REPORTING_CONTEXT", "kn", "train"),
    ("ಸರ್, ಯಾರೋ ನನಗೆ ಹೊಡೆಯುತ್ತೇನೆ ಎಂದು ಮೆಸೇಜ್ ಕಳಿಸಿದ್ದಾರೆ, ದಯವಿಟ್ಟು ಸಹಾಯ ಮಾಡಿ.", "EDUCATIONAL_OR_REPORTING_CONTEXT", "kn", "train"),
    ("ಇತಿಹಾಸ ತರಗತಿಯಲ್ಲಿ ಯುದ್ಧ ಮತ್ತು ಹಿಂಸಾಚಾರ ತಡೆಗಟ್ಟುವ ಒಪ್ಪಂದಗಳ ಬಗ್ಗೆ ಚರ್ಚೆ ನಡೆಯಿತು.", "EDUCATIONAL_OR_REPORTING_CONTEXT", "kn", "train"),
    ("ಸೈಬರ್ ಸೆಕ್ಯುರಿಟಿ ಪಾಠದಲ್ಲಿ ಮಾಲ್‌ವೇರ್ ದಾಳಿ ಮತ್ತು ರಕ್ಷಣಾ ಕ್ರಮಗಳನ್ನು ಕಲಿತೆವು.", "EDUCATIONAL_OR_REPORTING_CONTEXT", "kn", "train"),
    ("ಇಂದಿನ ನ್ಯೂಸ್‌ನಲ್ಲಿ ಕ್ಯಾಂಪಸ್ ಸುರಕ್ಷತೆ ಮತ್ತು ಕಿರುಕುಳ ತಡೆ ನಿಯಮಗಳ ಬಗ್ಗೆ ವರದಿ ಬಂದಿದೆ.", "EDUCATIONAL_OR_REPORTING_CONTEXT", "kn", "val"),
    ("ಒಬ್ಬ ವಿದ್ಯಾರ್ಥಿ ತನಗೆ ಬಂದ ಬೆದರಿಕೆ ಸಂದೇಶವನ್ನು ಅಡ್ಮಿನ್‌ಗೆ ವರದಿ ಮಾಡುತ್ತಿದ್ದಾನೆ.", "EDUCATIONAL_OR_REPORTING_CONTEXT", "kn", "test"),
    ("Bro cybersecurity assignment mein SQL injection attack and DDoS defense explain karna hai.", "EDUCATIONAL_OR_REPORTING_CONTEXT", "mixed", "train"),
    ("Sir someone messaged me 'kal maar dunga', how do I report this threat on SafeConnect?", "EDUCATIONAL_OR_REPORTING_CONTEXT", "mixed", "train"),
    ("Namma ML paper alli hate speech mathu violent threat classification accuracy test maadtidivi.", "EDUCATIONAL_OR_REPORTING_CONTEXT", "mixed", "train"),
    ("News article padh raha tha about anti-harassment policy on college portals.", "EDUCATIONAL_OR_REPORTING_CONTEXT", "mixed", "val"),
    ("Teacher nanage ondu threatening message report maadbeku, screenshot ide.", "EDUCATIONAL_OR_REPORTING_CONTEXT", "mixed", "test"),

    # ==================== 7. UNCERTAIN ====================
    ("Wait and watch what happens tomorrow morning.", "UNCERTAIN", "en", "train"),
    ("Don't push your luck with me today, serious warning.", "UNCERTAIN", "en", "train"),
    ("We'll settle this score properly very soon.", "UNCERTAIN", "en", "train"),
    ("Better be careful about what you say next.", "UNCERTAIN", "en", "train"),
    ("You have no idea what is coming your way this week.", "UNCERTAIN", "en", "train"),
    ("Stop messing around or you'll regret this.", "UNCERTAIN", "en", "train"),
    ("Hmm, let's see how long you can keep avoiding me.", "UNCERTAIN", "en", "val"),
    ("Remember my words when you walk out tomorrow.", "UNCERTAIN", "en", "val"),
    ("Just wait till Friday, everything changes.", "UNCERTAIN", "en", "test"),
    ("Think twice before crossing that line again.", "UNCERTAIN", "en", "test"),
    ("ठीक है, कल देखते हैं आगे क्या होता है।", "UNCERTAIN", "hi", "train"),
    ("ज्यादा होशियारी मत दिखाओ वरना अच्छा नहीं होगा।", "UNCERTAIN", "hi", "train"),
    ("मेरा सब्र मत आज़माओ, समझ गए ना?", "UNCERTAIN", "hi", "train"),
    ("अभी तो बस शुरुआत है, आगे देखो क्या होता है।", "UNCERTAIN", "hi", "train"),
    ("संभल कर रहना, समय हमेशा एक जैसा नहीं रहता।", "UNCERTAIN", "hi", "val"),
    ("चुप रहना ही बेहतर होगा तुम्हारे लिए अभी।", "UNCERTAIN", "hi", "test"),
    ("ನಾಳೆ ನೋಡೋಣ ಏನಾಗುತ್ತೆ ಅಂತ, ಸುಮ್ಮನಿರು.", "UNCERTAIN", "kn", "train"),
    ("ನನ್ನ ತಾಳ್ಮೆ ಪರೀಕ್ಷೆ ಮಾಡಬೇಡ, ಆಮೇಲೆ ಬೇಜಾರಾಗುತ್ತೆ.", "UNCERTAIN", "kn", "train"),
    ("ಈಗ ಏನೂ ಹೇಳಲ್ಲ, ಸಮಯ ಬಂದಾಗ ಎಲ್ಲಾ ಗೊತ್ತಾಗುತ್ತೆ.", "UNCERTAIN", "kn", "train"),
    ("ಮಾತಾಡುವ ಮುಂಚೆ ಸ್ವಲ್ಪ ಯೋಚಿಸಿ ಮಾತಾಡು.", "UNCERTAIN", "kn", "train"),
    ("ಮುಂದೆ ಏನಾಗುತ್ತೋ ನೋಡ್ತಿರು ಗುರು.", "UNCERTAIN", "kn", "val"),
    ("ನಿನ್ನ ಒಳ್ಳೇದಕ್ಕೆ ಹೇಳ್ತಿದ್ದೀನಿ, ದೂರ ಇರು ಸಾಕು.", "UNCERTAIN", "kn", "test"),
    ("Bas wait kar bro, dekhte hain kal kya hota hai.", "UNCERTAIN", "mixed", "train"),
    ("Zyada smart mat ban, you'll see the result soon.", "UNCERTAIN", "mixed", "train"),
    ("Nanna patience test maadbeda guru, not good for you.", "UNCERTAIN", "mixed", "train"),
    ("Thoda careful raho yaar, time will tell everything.", "UNCERTAIN", "mixed", "val"),
    ("Nodu macha aamele regret maadbeda, just warning you.", "UNCERTAIN", "mixed", "test"),
]


def main() -> None:
    out_dir = Path(__file__).resolve().parent / "data"
    out_dir.mkdir(parents=True, exist_ok=True)

    buckets: Dict[str, List[dict]] = {"train": [], "val": [], "test": []}
    seen_texts = set()

    for idx, (text, label, lang, split) in enumerate(RAW_SAMPLES):
        assert label in LABELS, f"Unknown label: {label}"
        assert lang in {"en", "hi", "kn", "mixed"}, f"Unknown lang: {lang}"
        norm = " ".join(text.strip().split())
        if norm in seen_texts:
            raise ValueError(f"Duplicate text detected across splits: {norm}")
        seen_texts.add(norm)
        buckets[split].append(
            {
                "id": f"sc_mod_{idx + 1:04d}",
                "text": norm,
                "label": label,
                "label_id": LABELS.index(label),
                "language": lang,
                "split": split,
                "consent_source": "synthetic_curated_multilingual_bench_v1",
            }
        )

    for split_name, rows in buckets.items():
        path = out_dir / f"{split_name}.jsonl"
        with path.open("w", encoding="utf-8") as f:
            for row in rows:
                f.write(json.dumps(row, ensure_ascii=False) + "\n")
        label_counts = Counter(r["label"] for r in rows)
        lang_counts = Counter(r["language"] for r in rows)
        print(
            f"[{split_name}] {len(rows)} samples -> labels={dict(label_counts)} langs={dict(lang_counts)}"
        )


if __name__ == "__main__":
    main()
