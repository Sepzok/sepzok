import { CLOUD_BACKUP_AVAILABLE } from '../../../cloud/backupAvailability.ts'
import { PERSONAL_WEB } from '../../../personalWeb.ts'

/** In-app help: how to use host features. */
export const helpEn: Record<string, string> = {
  'help.hint': 'Browse by topic.',
  'help.openSettings': 'Open this setting',

  'help.section.start.title': 'Getting started',
  'help.section.start.preview': 'What Sepzok is, and the bottom bar',
  'help.section.home.title': 'Home',
  'help.section.home.preview': 'Apps in use, scan, and look',
  'help.section.library.title': 'Apps',
  'help.section.library.preview': 'Mine, built-in, open a file, and sharing',
  'help.section.discover.title': 'Discover',
  'help.section.discover.preview': 'Try first, then add to your library',
  'help.section.make.title': 'Make an app',
  'help.section.make.preview': 'Say what you need, then refine the preview',
  'help.section.ask.title': 'Tell Studio',
  'help.section.ask.preview': 'What to say for each capability',
  'help.section.create.title': 'Games and 3D',
  'help.section.create.preview': 'Make a playable round, or a prop',
  'help.section.ai.title': 'AI and input',
  'help.section.ai.preview': 'Official AI, speech, keyboard',
  'help.section.connect.title': 'Connections and display',
  'help.section.connect.preview': 'Local services and cast',
  'help.section.account.title': 'Account and data',
  'help.section.account.preview': 'Sign-in, credits, billing, delete account, privacy',
  'help.section.support.title': 'Troubleshooting and contact',
  'help.section.support.preview': 'Sign-in, billing, restore data, reach us',
  'help.section.more.title': 'More in Settings',
  'help.section.more.preview': 'Display, themes, audit, and developer options',

  'help.article.start-what.title': 'What Sepzok is',
  'help.article.start-what.preview': 'Make, run, and take it with you',
  'help.article.start-what.body':
    !CLOUD_BACKUP_AVAILABLE
      ? 'Sepzok lets you make, run, and carry your own things on this phone. That can be a small tool for yourself, or a short playable clip.\n\nFinished apps stay on this device. You can open installed apps without signing in.\n\nSigning in is for official models and sending feedback to us. To make something new, tap Create on the dock and say what you want.'
      : 'Sepzok lets you make, run, and carry your own things on this phone. That can be a small tool for yourself, or a short playable clip.\n\nFinished apps stay on this device. You can open installed apps without signing in.\n\nSigning in is for official models, official backups, and sending feedback to us. To make something new, tap Create on the dock and say what you want.',

  'help.article.start-tabs.title': 'The bottom bar',
  'help.article.start-tabs.preview': 'Create, Manage, Dictate, Discover, Settings',
  'help.article.start-tabs.body':
    'The dock on Home is the daily path: Create, Manage, Dictate, Discover, Settings. Dictate sits in the center. Tap Create to make something new; Manage for conversations; Discover to browse these apps and Make this; Settings for options. Opening one covers the dock; Back returns to Home.\n\nTo change colors or the home bundle, go to Settings → Themes.',

  'help.article.start-first.title': 'Make the first thing',
  'help.article.start-first.preview': 'Say what you want, then refine the preview',
  'help.article.start-first.body':
    'Tap Create on the dock. Say what you want, such as “log how many glasses of water I drank today.”\n\nLook at the preview, then say what to change. When it is good enough, keep it.\n\nYou can open it later from Home or Manage, and tap Edit to keep refining.',

  'help.article.home-inuse.title': 'Home grid',
  'help.article.home-inuse.preview': 'Icons on Home, swipe for the next page',
  'help.article.home-inuse.body':
    'Home is an icon grid on the wallpaper. Swipe sideways for the next page.\n\nTap an icon to use it. Manage apps is in the left dock menu: tidy on Home, then tap Done to open apps normally again.\n\nIf Home is empty, tap Create to make something, or go to Discover and try one. Unfinished work is marked; tap it to continue the same conversation.',

  'help.article.home-dictate.title': 'Hold to talk',
  'help.article.home-dictate.preview': 'Hold the center dock slot to talk, release to stop',
  'help.article.home-dictate.body':
    'The center dock slot is Dictate: hold to talk, release to stop; a short tap only reminds you to hold.\n\nHold to talk to name an installed app or one of its actions and include a line, for example “Open Home quick actions, jot a note: buy milk.” It will ask first, then open.\n\nWhen Home is still empty, tap Create to make something, or look in Discover.',

  'help.article.home-scan.title': 'Scan',
  'help.article.home-scan.preview': 'Point at a code to open what it means',
  'help.article.home-scan.body':
    'Home can scan a code. Sepzok opens whatever the code is for, such as casting to a display or joining a nearby transfer.\n\nAn app you make can also handle its own codes. Add it to your library first, then scan a code that starts with the agreed prefix, such as demosc: plus the rest.\n\nIf it does not recognize the code, try another. Allow the camera when asked.',

  'help.article.home-theme.title': 'Themes and home bundles',
  'help.article.home-theme.preview': 'Colors, icons, and how Home is laid out',
  'help.article.home-theme.body':
    'Settings → Themes: change colors and icons. Light and dark follow the Display switch.\n\nYou can also change the home bundle. The default is the home dashboard.\n\nSettings → Display: light, dark, or follow the system.',

  'help.article.library-shelves.title': 'My apps',
  'help.article.library-shelves.preview': 'What you finished or added',
  'help.article.library-shelves.body':
    'My apps in the library is what you finished or added.\n\nYou can also open Discover and tap Make this, or bring apps in from a file or Nearby transfer. You can open installed apps without signing in.',

  'help.article.library-open.title': 'Open and edit',
  'help.article.library-open.preview': 'Plus to make one; tap to open or Manage',
  'help.article.library-open.body':
    'Chats and other lists still open from their own entries. On Home, open Manage apps from the left dock menu to tidy the wallpaper grid. The top bar covers multi-select and show/hide categories; the bottom bar opens the organize assistant; Recently deleted is a category chip. Tap Done to open apps normally again.\n\nUse the app menu to rename, set a category, share, delete, or manage permissions. Deleted apps sit in Recently deleted and can be restored.',

  'help.article.library-transfer.title': 'Import, export, nearby',
  'help.article.library-transfer.preview': 'Files, clipboard, a phone next to you',
  'help.article.library-transfer.body':
    'The app menu can export a file, copy to the clipboard, or share to another app.\n\nOn the same Wi-Fi, use Nearby transfer on both phones, then point at or pick the other phone. From the computer preview, open Discover → Nearby transfer, tap an app, and scan the code on the phone.\n\nTo take someone else’s app, import it from a file or the clipboard.',

  'help.article.library-pin.title': 'Home screen, export as web, and install package',
  'help.article.library-pin.preview': 'Home screen, export as web, or pack an install file',
  'help.article.library-pin.body':
    'You can put a frequently used app on the system home screen. Next time, tap the icon to open it.\n\nFor a separate web-app icon: choose Export as web in the app menu, put the zip on any HTTPS static host you control, open that URL in Safari, then Add to Home Screen. Sepzok does not upload for you or recommend a particular free host. Only apps that fit the web tier can be exported.\n\nLocal data in the home-screen web app can be lost if website data is cleared. Use Export data in the web app, then Import data backup in Sepzok to write it into the library copy. The web app also reminds you to back up on an interval when you open it.\n\nThe installed app can also pack an app into an install file: choose Make install package in the app menu, then send it or install it here first. Opening that package launches this app. This is not available on the web.',

  'help.article.library-restore.title': 'Restore and undo an update',
  'help.article.library-restore.preview': 'Library Recently deleted, follow official, go back',
  'help.article.library-restore.body':
    PERSONAL_WEB
      ? 'Deleted apps sit in Recently deleted in the library and can be restored.'
      : 'Deleted apps sit in Recently deleted in the library and can be restored.\n\nAfter an official app updates, the menu can Follow official update or Go back to before the update.\n\nLocal backups are in Settings → Data → Local data. After a reinstall, restore from that file.',

  'help.article.discover-try.title': 'Try and add to your library',
  'help.article.discover-try.preview': 'Try one first, keep it if it fits',
  'help.article.discover-try.body':
    'Discover shows example cards; tap Make this to make one in the same style. Nearby transfer and import sit at the top.\n\nApps that are not in the install package are opened from a file or Nearby transfer.\n\nPairing and peer apps live under Home → Linked. Import from a file or the clipboard is also in the Apps menu.',

  'help.article.open-app-replica.title': 'Use the same app on multiple devices',
  'help.article.open-app-replica.preview': 'Choose the data source when you open their app',
  'help.article.open-app-replica.body':
    'On Home, switch to Linked: devices you have already connected join on their own and show their apps. The first time you pair, check the nearby device code, then allow this device to be found.\n\nWhen you open their app, choose how to open it: Use my own data adds the app on this device; Use their data stays on Linked. Offline, you can view what was saved. The next sync follows their copy.',

  'help.article.make-describe.title': 'How to describe it',
  'help.article.make-describe.preview': 'Who it is for, and what it does',
  'help.article.make-describe.body':
    'Tap Create to start. Say who it is for and what it does, such as “remind me to take my pills” or “a short game I can record.”\n\nAsk for one thing at a time. Look at the preview, then keep changing it. To see what else you can ask for, open How to use → Tell Studio.\n\nColors, layout, and input that you asked to remember will not be asked again. Change them in Settings → Making preferences.',

  'help.article.make-preview.title': 'Preview and keep editing',
  'help.article.make-preview.preview': 'See it first, then say what to change',
  'help.article.make-preview.body':
    'Look at the preview first. Say what to change.\n\nWhen it is done, it returns to Home or Apps. Open it anytime, or tap Edit to keep refining.\n\nYou can also record the screen and send it to someone.',

  'help.article.make-plan-history.title': 'Version history',
  'help.article.make-plan-history.preview': 'Browse earlier task plans',
  'help.article.make-plan-history.body':
    'On the Make page, open History for Version history. It has two lists: plan versions and app versions.\n\nOpen an earlier plan version to read that checklist; the current one stays on the plan page. After the first edition, the blueprint is listed here too.\n\nApp versions can be restored to an earlier one, with a confirmation first.',

  'help.article.make-prefs.title': 'Making preferences',
  'help.article.make-prefs.preview': 'Remembered choices are not asked again',
  'help.article.make-prefs.body':
    'Choices you made while creating, and asked to remember, are stored in Settings → Making preferences.\n\nTurn off Remember this choice, and the next app of this kind will ask again.',

  'help.article.make-repair.title': 'Send for official repair',
  'help.article.make-repair.preview': 'While editing, send it to official help',
  'help.article.make-repair.body':
    'While editing an app, the menu can Send for official repair. Say what is wrong, then confirm to send the code.\n\nSign in first. Progress is in Settings → Help and feedback. When a fix is ready, you can install it over the copy on this phone.\n\nEveryday use does not need this.',

  'help.article.ask-how.title': 'How to say it',
  'help.article.ask-how.preview': 'Who it is for, what it does, then one capability',
  'help.article.ask-how.body':
    'Tap Create. Say who it is for and what it does. Then add one capability, such as “remind me at a time” or “hold to talk and get text.”\n\nThe articles below list what you can say. If there is a demo, open Apps → Built-in first. If there is no demo, just say it.\n\nAsk for one thing at a time. Look at the preview, then keep changing it.\n\nTo have Studio open an installed app now and include content, see Have Studio open it now.',

  'help.article.ask-invoke.title': 'Have Studio open it now',
  'help.article.ask-invoke.preview': 'Name an installed app and include a line of content',
  'help.article.ask-invoke.body':
    'The articles above are for making a new app. This one is for when you are editing: have Studio do it now.\n\nThe app must already be in your library, and it needs a quick action or a way to receive content. You can open Apps → Built-in → Capabilities, try Home quick actions, add it to your library, then try again.\n\nYou can say “Open Home quick actions, jot a note: buy milk” or “Use that notes app to jot: meeting tomorrow afternoon.”\n\nThe first time, it will ask whether to open the app and include content. To stop allowing that, go to Settings → Developer options → Cross-app code reference and revoke it.\n\nTo try APIs you connected yourself or search the web, see Your APIs and a room nearby and Search the web.',

  'help.article.ask-remind.title': 'Reminders and call-backs',
  'help.article.ask-remind.preview': 'Timed reminders, full-screen wake and info-bar notices',
  'help.article.ask-remind.body':
    'There is no separate Settings item. Open Apps → Built-in → Alerts and try Reminder demo, Fullscreen alert demo, or Home info-bar demo.\n\nYou can say “remind me to drink water in ten minutes,” “wake me back to this app,” or “show me a line in the home info bar.”\n\nA reminder only fires after you add the app to your library. Preview explains; it does not pretend the reminder is set.',

  'help.article.ask-share.title': 'Share and clipboard',
  'help.article.ask-share.preview': 'Receive share, send out, copy, make an app from a share',
  'help.article.ask-share.body':
    'There is no separate Settings item. Open Apps → Built-in → Share.\n\nYou can say “take text from another app,” “send this result out,” or “copy this, or paste from the clipboard.”\n\nSystem share starts from Share to Sepzok in another app. Pick which app should take it, or make a new app from that content. Clipboard read and write need a tap in the app.',

  'help.article.ask-home.title': 'App list actions and scan',
  'help.article.ask-home.preview': 'Quick actions and your own codes',
  'help.article.ask-home.body':
    'There is no separate Settings item. Open Apps → Built-in → Capabilities and try Home quick actions or Scan to open. Quick actions only show after you add the app to your library, then tap Actions on the Apps list. Opening a built-in trial will not put Actions on the list.\n\nAfter it is in the library, you can also hold to talk and say the action name. While editing, to have Studio open it now and include content, see Have Studio open it now.\n\nYou can say “add two quick actions on the app list, one to jot a note and one to search,” or “open this app when I scan a code that starts with demosc:.”\n\nFor scan: open or add Scan to open once, then scan a code with that prefix from Home. Display and chat codes are still recognized first. For the list line, see App list one-line summary.',

  'help.article.ask-list.title': 'App list one-line summary',
  'help.article.ask-list.preview': 'The app list row shows the current state',
  'help.article.ask-list.body':
    'There is no separate Settings item. Open Apps → Built-in → Capabilities → Home summary. Add it to your library first, then look at that row on the Apps list. Opening a built-in trial will not show the line.\n\nYou can say “the app list row should say how many cups I drank today” or “that row should show the last note.”\n\nThe line stays on this phone. It is not written into the app description and does not travel with an exported package.',

  'help.article.ask-device.title': 'Photos, steps, orientation, stay awake',
  'help.article.ask-device.preview': 'Camera, step count, landscape, keep the screen on',
  'help.article.ask-device.body':
    'There is no separate Settings item. Open Apps → Built-in → Display. For stay-awake and haptics, open Keep awake and haptic.\n\nYou can say “pick a photo from the library,” “how many steps today,” “this game should be landscape,” or “keep the screen on for this round, and vibrate on a hit.”\n\nSteps, stay-awake, and haptics are not available on the web; use the installed app.',

  'help.article.ask-look.title': 'How the page looks',
  'help.article.ask-look.preview': 'Safe area, sheets, status bar, theme, one page',
  'help.article.ask-look.body':
    'There is no separate Settings item. Open Apps → Built-in → Display and Capabilities.\n\nYou can say “keep buttons clear of the notch,” “the start sheet should stay fully on screen,” “match the status bar to this page,” “let me switch light and dark in the app,” or “keep what I typed after refresh.”\n\nWhole-phone light and dark stay in Settings → Display.',

  'help.article.ask-ai.title': 'Answers, translate, look at a photo',
  'help.article.ask-ai.preview': 'One-shot, streaming, look at a photo, translate',
  'help.article.ask-ai.body':
    'Official chat is in Settings → AI. Dictation and read-aloud are in Settings → Speech and models. You can also open Discover and tap Make this to start from an example.\n\nYou can say “one clear answer,” “show the words as they arrive,” “ask what is in this photo,” or “translate Chinese and English.” Translate also has an online app.',

  'help.article.ask-keyboard.title': 'Make a keyboard and polish',
  'help.article.ask-keyboard.preview': 'Sepzok keyboard, dictation, polish after typing',
  'help.article.ask-keyboard.body':
    'Settings → Developer options → Keyboard: choose the Sepzok keyboard or dictation. It only takes over the system keyboard after you tap it. A keyboard app you make will appear in this list. Try Sepzok dictation online first.\n\nYou can say “make a keyboard that turns hold-to-talk into text,” “let me press two keys at once,” or “fit the keyboard to the system slot.”\n\nPasswords and lock-screen PIN digits are never written or polished.',

  'help.article.ask-connect.title': 'Your APIs and a room nearby',
  'help.article.ask-connect.preview': 'Local services, a LAN room',
  'help.article.ask-connect.body':
    'Local services is in Settings → Developer options. External HTTP and on-phone MCP are connected there; keys stay on this phone.\n\nYou can say “list the APIs I allowed and try one” or “open a room on the same Wi-Fi.”\n\nWeb search, saving to your server, and reusing a scanned connection are in the next articles.',

  'help.article.ask-search.title': 'Search the web',
  'help.article.ask-search.preview': 'Search the web for a phrase',
  'help.article.ask-search.body':
    'There is no separate Settings item. Open Apps → Built-in → Capabilities → Web search. If search is not ready or not allowed, it will say so and will not pretend it found results.\n\nYou can say “search the web for this.”',

  'help.article.ask-connections.title': 'Reuse a scanned connection',
  'help.article.ask-connections.preview': 'After Kouxin scans once, other apps can continue',
  'help.article.ask-connections.body':
    'There is no separate Settings item. Open Apps → Built-in → Capabilities → Paired connections. If none are listed, scan a login code once in Kouxin.\n\nYou can say “reuse the connection Kouxin already scanned; this app should not scan again.”\n\nSign in first. The other person can reply from the link without installing Sepzok.',

  'help.article.ask-weixin.title': 'Chat, shopfront, and computer chat',
  'help.article.ask-weixin.preview': 'Shopfront, chat, companion, Computer chat',
  'help.article.ask-weixin.body':
    'Shopfront, chat, companion, and Computer chat are installed by opening a file. Settings has no separate item for them.\n\nYou can say “make a shop card and send the link out,” “make a mailbox and invite someone to chat,” or “let me speak to get things done on this phone.”\n\nShopfront needs a claimed Sepzok node (My devices) first. Chat needs a Sepzok account. In Computer chat, scan the sign-in code or paste it. The other person can reply from the link without installing Sepzok.',

  'help.article.ask-game.title': 'Flat games and 3D',
  'help.article.ask-game.preview': 'Tap to play, or a 3D round',
  'help.article.ask-game.body':
    'Flat games have no separate Settings item. Open Apps → Built-in → Capabilities → 2D canvas game. You can say “tap left or right to catch coins.”\n\nFor 3D games or a full match, use Make a game and say “a round I can walk and fight in.” Turn on 3D games first. Free art packs need a network prepare step.\n\nMake props in 3D modeling, then bring them into the game.',

  'help.article.ask-studio.title': 'Only when you edit an app',
  'help.article.ask-studio.preview': 'Tests, art, scenes, home layout, shorter notes',
  'help.article.ask-studio.body':
    'These have no Settings item, and they are not for everyday play. Say them when you are editing an app.\n\nYou can say “add a few tests to this app,” “put this picture into the app,” “send one result to the scene,” “try a different home layout,” or “shorten this note.”\n\nQuick actions and ways to receive content can be opened by Studio with a line included. To stop allowing that, go to Settings → Developer options → Cross-app code reference and revoke it.\n\nScene ports and session archive have demos in Apps → Built-in → Capabilities. Home bridge, summaries, and free art packs are only used while editing.',

  'help.article.create-play.title': 'Make a game',
  'help.article.create-play.preview': 'Describe a playable round',
  'help.article.create-play.body':
    'Settings or Apps can open Make a game. Describe a small playable game; when it is ready it is delivered to the library.\n\nFor a flat game, say “tap left or right to catch coins.” For 3D, say “a round I can walk and fight in.”\n\nOpen it in Sepzok to play. Start with a round that is fun to play.',

  'help.article.create-p3d.title': '3D modeling',
  'help.article.create-p3d.preview': 'Make a prop, then use it in an app',
  'help.article.create-p3d.body':
    '3D modeling is for making props, then bringing them back into a game or app.\n\nTurn it on and allow it in Settings first. Finished props can be used in an app.',

  'help.article.create-draw.title': 'Draw assets',
  'help.article.create-draw.preview': 'Draw icons and sprites, then use them in an app',
  'help.article.create-draw.body':
    'Draw assets is for making icons and sprites, then bringing them back into an app.\n\nTurn it on and allow it in Settings first. Finished pictures can be used in an app.',

  'help.article.ai-official.title': 'Official AI',
  'help.article.ai-official.preview': 'Official models and allowance after sign-in',
  'help.article.ai-official.body':
    'Making apps and chatting can use the official model. Choose it in Settings → AI, and sign in to your Sepzok account first. You will be told when the allowance runs out.\n\nWithout signing in, installed apps still open.',

  'help.article.ai-ondevice.title': 'On-device models',
  'help.article.ai-ondevice.preview': 'Shipped in some versions, for short answers',
  'help.article.ai-ondevice.body':
    'In versions that include on-device models, you can download one to this phone for short questions without using official chat.\n\nDownload and turn it on in Settings → Speech and models. Tell Studio “short answers on this phone” or “polish what I just typed with the on-device model.”',

  'help.article.ai-speech.title': 'Speech',
  'help.article.ai-speech.preview': 'Dictation and read-aloud, also offline',
  'help.article.ai-speech.body':
    'Settings → Speech and models: dictation and read-aloud.\n\nIn an app, hold the text field to talk and release to get text. You can also switch to the hold-to-talk bar. The first time, allow the microphone. Tell Studio “hold to talk and get text” or “read this out loud.”\n\nRead-aloud can pick a voice. Longer text is read in parts.',

  'help.article.ai-keyboard.title': 'Keyboard',
  'help.article.ai-keyboard.preview': 'Sepzok keyboard and dictation',
  'help.article.ai-keyboard.body':
    'Settings → Developer options → Keyboard: choose the Sepzok keyboard or dictation. It only takes over the system keyboard after you tap it.\n\nA keyboard app you make will appear in this list. What to say to Studio is in How to use → Tell Studio → Make a keyboard and polish.\n\nPasswords and lock-screen PIN digits are not written in.',

  'help.article.connect-gateway.title': 'Local services',
  'help.article.connect-gateway.preview': 'Let an app call a service you allowed',
  'help.article.connect-gateway.body':
    'Settings → Developer options → Local services lets an app call an API you allowed, such as your own business system, a news feed, or a phone MCP.\n\nPair first, then allow each app. Keys stay on this device and are not included when you export an app.\n\nFor a service on a computer, paste the configuration shown on the page.\n\nTo open an installed app and include content, see Hold to talk and Have Studio open it now.',

  'help.article.connect-cast.title': 'Cast to a display',
  'help.article.connect-cast.preview': 'Same Wi-Fi, or remote cast',
  'help.article.connect-cast.body':
    'On the same Wi-Fi: open the discover page on the computer and type the numbers from the phone. After they match, confirm the four digits on the phone, then pick an app to cast.\n\nOn a different network: switch to remote cast. Scan the code on the computer, or enter the display code. Scanning only requests; the computer still confirms the four digits and allows it, then you pick an app.\n\nAfter you connect, you can also send files either way. Edit apps and send them to the phone from Sepzok on the computer. Tap End cast when you are done.\n\nScan on Home can also start this.',

  'help.article.connect-share.title': 'System share',
  'help.article.connect-share.preview': 'Come in from another app, or send out',
  'help.article.connect-share.body':
    'Other apps can Share to Sepzok. Pick which app should take it, or make a new one from that content. You can also tell Studio “make a note from what was just shared in.”\n\nAn app in Sepzok can also Share to… someone else. Tell Studio “take text from another app” or “copy this to the clipboard.”\n\nTo give an app to someone, share it, export a file, or use Nearby transfer.',

  'help.article.account-login.title': 'Sign in to Sepzok',
  'help.article.account-login.preview': !CLOUD_BACKUP_AVAILABLE
    ? 'Official models and feedback'
    : 'Official models, official backup, send us feedback',
  'help.article.account-login.body':
    !CLOUD_BACKUP_AVAILABLE
      ? 'Sign in at the top of Settings to use official models or send feedback.\n\nYou can open saved projects without signing in.'
      : 'Official models, official backups, sending us feedback, chat, and remote cast need you to sign in to a Sepzok account first.\n\nTap Sign in at the top of Settings. This is the official Sepzok service, not a server you run yourself.\n\nWithout signing in, installed apps still work as usual.',

  'help.article.home-cloud.title': 'Home: My devices and Linked',
  'help.article.home-cloud.preview': 'Your devices and other people’s Sepzok',
  'help.article.home-cloud.body':
    'The home strip switches My devices and Linked.\n\nMy devices is this device plus other Sepzok instances you confirmed as yours (including ones on a server). Linked is someone else’s Sepzok. Home has My devices and Linked only.',

  'help.article.account-backup.title': 'Cloud backup',
  'help.article.account-backup.preview': 'Sign in, then upload a backup or export a file',
  'help.article.account-backup.body':
    'Sign-in is Account & sign-in at the top of Settings. Cloud backup is under Settings → Data.\n\nUploads are backups. Uninstall clears apps on this device; restore from this backup. You can also export a file or import from a file. It does not sync everything in the background.\n\nIf the backup includes local API settings, do not send it to anyone else.',

  'help.article.account-feedback.title': 'Help and feedback',
  'help.article.account-feedback.preview': 'Say what happened and what you want',
  'help.article.account-feedback.body':
    'Send feedback from the top of Settings. Say what happened and what you want.\n\nFor a light app, use Feedback & report next to Looks good in Studio, in the app menu, or from the top-right while running fullscreen. Progress shows under My feedback.\n\nYou can also call 12377 for illegal or harmful content online.\n\nYou can attach a run log. It stays on this phone until you confirm sending it.',

  'help.article.account-update.title': 'App update',
  'help.article.account-update.preview': 'Check and install a new version',
  'help.article.account-update.body':
    'The installed app checks for a new version under Settings → About Sepzok. You will be told when one is available, and Me can show a red dot.\n\nIt does not download by itself. Follow the prompt to install.',

  'help.article.account-quota.title': 'Plans and credits',
  'help.article.account-quota.preview': 'What is included and how credits are used',
  'help.article.account-quota.body.cn':
    'Plans include credits for official AI and other official services. Prices are on the site price page. Monthly granted credits reset each billing cycle; purchased credit packs last until used up. Use order: monthly grant, bonus, then purchased. Credits are for official services only and cannot be transferred or cashed out.\n\nAfter sign-in, open Settings → Account and check the credits row, or Settings → AI → View credits.',
  'help.article.account-quota.body.intl':
    'Plans include credits for official AI and other official services where offered in your edition. Subscriptions include shared daily credits; packs are consumed by remaining balance. Credits are for official services only.\n\nAfter sign-in, open Settings → Account or Settings → AI to see remaining credits and purchase options.',

  'help.article.account-billing.title': 'Buy, renew, and cancel',
  'help.article.account-billing.preview': 'How you pay and what happens when a term ends',
  'help.article.account-billing.body.cn':
    'On the site price page, pay once with Alipay. There is no auto-renewal. When the paid term ends you return to the free tier and can buy again.\n\nAfter sign-in, open Settings → Account and use the subscribe or purchase row on that page.',
  'help.article.account-billing.body.intl':
    'On the web checkout, subscribe through Paddle, including a 7-day trial where offered. It renews automatically until you cancel in the Paddle customer portal.\n\nPurchases through Google Play or the App Store are managed in that store’s subscription settings. Entry: Settings → Account.',

  'help.article.account-refund.title': 'Billing and refunds',
  'help.article.account-refund.preview': 'Refund unused portion within 14 days',
  'help.article.account-refund.body.cn':
    'Within 14 days of purchase (day 14 included), you can request a refund of the unused portion. Subscriptions use the used share of monthly credits in the current term; packs use remaining credit share. Used credits are not refunded. After a refund, the plan returns to free and pack balance is cleared.\n\nEmail contact@sepzok.com with the phone number on your Sepzok account, payment channel (Alipay), and order id or charge date. Refunds go back to the original payment method. Store purchases follow store rules.',
  'help.article.account-refund.body.intl':
    'Within 14 days of purchase (day 14 included), you can request a refund of the unused portion. Subscriptions use used credits in the current billing period; packs use unused credit share. Benefits are removed after refund.\n\nEmail contact@sepzok.com with your billing email and charge date, or apply through Paddle (paddle.net). Store purchases follow store refund rules.',

  'help.article.account-close.title': 'Delete account and data',
  'help.article.account-close.preview': 'What is deleted and what is kept',
  'help.article.account-close.body.cn':
    'In the app: Settings → Account → Delete account. On the web: the account deletion page on sepzok.com. Takes effect immediately and cannot be undone.\n\nBefore deleting, export or remove cloud backups under Settings → Data → Cloud backup. Account profile, sign-in, backups, and uploaded diagnostics are removed; order and payment records are kept as required by law. Light apps and files that exist only on device are not deleted by account deletion.',
  'help.article.account-close.body.intl':
    'In the app: Settings → Account → Delete account. On the web: https://en.sepzok.com/account-delete.en.html. Cannot be undone.\n\nCloud content and usage tied to the account are removed; order records are kept as required. On-device light apps and files are not deleted unless you remove them in the app or uninstall.',

  'help.article.account-permissions.title': 'Permissions',
  'help.article.account-permissions.preview': 'When we ask and what breaks if you decline',
  'help.article.account-permissions.body.cn':
    'Camera: scan and in-app photos when you use those features; declining disables them.\n\nNotifications: when first needed on Android 13+.\n\nNetwork: official AI, sign-in, and billing. See Settings → Privacy → Network.\n\nForeground service: keeps create tasks running in the background. Sideload builds also ask to install apps for in-app updates. Photos use the system picker without broad album access. Change any permission in system settings.',
  'help.article.account-permissions.body.intl':
    'Microphone: dictation and similar features on first use; declining disables dictation.\n\nCamera: scan and in-app photos when used.\n\nNotifications: when first needed.\n\nNetwork: official AI and account services. See Settings → Privacy → Network.\n\nPhotos use the system picker where possible. Change permissions in system settings.',

  'help.article.account-privacy.title': 'Privacy and where data goes',
  'help.article.account-privacy.preview': 'On device vs official online services',
  'help.article.account-privacy.body.cn':
    'Light apps and their data stay on device by default. After sign-in, account data, cloud backups, diagnostics, and feedback go to Sepzok official services in mainland China.\n\nShare Diagnostics is under Settings → Privacy & diagnostics and is off by default. Auto-send and Share Session Content are available only after it is on. Turning Share Diagnostics off stops new uploads and clears conversation text already sent. Delete sent items under Settings → Privacy & diagnostics → Sent to online services. Network log: Settings → Privacy → Network.',
  'help.article.account-privacy.body.intl':
    'Light apps stay on device by default. After sign-in, account and optional diagnostics go to Sepzok services for your edition.\n\nShare Diagnostics is under Settings → Privacy & diagnostics and is off by default. Turning it off stops new diagnostic uploads. Delete sent content under Sent to online services. Export, restrict, and erase rights: https://en.sepzok.com/privacy-rights.en.html and related settings entries.',

  'help.article.account-ai-content.title': 'AI-generated content',
  'help.article.account-ai-content.preview': 'Accuracy, labeling, and reporting',
  'help.article.account-ai-content.body':
    'Official AI output may be wrong and is not professional legal, medical, or financial advice. Check facts before you publish or share.\n\nWhen you publicly share AI-generated content, label it as required by applicable rules. Report problems via Feedback & report in the app or email contact@sepzok.com.',

  'help.article.account-report.title': 'Reports and complaints',
  'help.article.account-report.preview': 'In-app entry and authorities',
  'help.article.account-report.body.cn':
    'In the app: Settings → Help & feedback, or Feedback & report in Studio, the app menu, or fullscreen. Infringement notices: contact@sepzok.com.\n\nMainland China hotlines: 12377 (illegal/harmful online content), 12315 (consumer complaints), 12321 (spam and harmful network information). Progress under My feedback.',
  'help.article.account-report.body.intl':
    'In the app: Settings → Help & feedback, or Feedback & report in Studio, the app menu, or fullscreen. Email contact@sepzok.com for infringement and complaints.\n\nYou may also contact your local data-protection or consumer authority. Progress under My feedback.',

  'help.article.support-login.title': 'No verification code or sign-in fails',
  'help.article.support-login.preview': 'SMS, network, and version',
  'help.article.support-login.preview.cn': 'SMS, network, and version',
  'help.article.support-login.preview.intl': 'Email code, network, and version',
  'help.article.support-login.body.cn':
    'No SMS code: check the phone number and signal, wait about one minute, then resend. Still failing: email contact@sepzok.com with the number and time.\n\nSign-in fails: open Settings → Privacy → Network and ensure networking is on; turn off VPN; update the app and try again.\n\nAvoid rapid repeated code requests.',
  'help.article.support-login.body.intl':
    'No email code: check spam and the address spelling; wait a few minutes and retry.\n\nSign-in fails: check Settings → Privacy → Network; turn off VPN; update the app. For Google or Apple sign-in, stay signed into that account on the device.\n\nStill failing: email contact@sepzok.com with your address and time.',

  'help.article.support-ai.title': 'Official AI stuck or out of credits',
  'help.article.support-ai.preview': 'Sign-in, network, and credits',
  'help.article.support-ai.body.cn':
    'Confirm you are signed in and Settings → Privacy → Network has not blocked networking.\n\nIf out of credits: open Settings → Account (credits row) or Settings → AI → View credits.\n\nIf it hangs: force-stop the app and reopen; if it persists, send feedback from Settings → Help & feedback with time and steps.',
  'help.article.support-ai.body.intl':
    'Confirm sign-in and that networking is allowed (Settings → Privacy → Network).\n\nIf out of credits: Settings → Account or Settings → AI.\n\nIf it hangs: force-stop and reopen; then send feedback with time and steps.',

  'help.article.support-payment.title': 'Paid but plan not updated',
  'help.article.support-payment.preview': 'Wait, verify, then contact us',
  'help.article.support-payment.body.cn':
    'After payment, open Settings → Account and check plan and credits; wait a few minutes and refresh.\n\nIf unchanged: email contact@sepzok.com with phone number on account, payment channel (Alipay), and order id or charge date. Do not pay again before confirming failure.\n\nPurchases made inside a marketplace app follow that marketplace’s billing rules.',
  'help.article.support-payment.body.intl':
    'After payment, check Settings → Account; wait and refresh.\n\nIf unchanged: email contact@sepzok.com with billing email and charge date, or check with Paddle. Do not double-pay.\n\nApp Store or Google Play purchases follow store records.',

  'help.article.support-restore.title': 'App will not open or data is missing',
  'help.article.support-restore.preview': PERSONAL_WEB
    ? 'Reopen Sepzok and check Recently Deleted'
    : 'Restart, reinstall, and backup',
  'help.article.support-restore.body.cn':
    PERSONAL_WEB
      ? 'Close Sepzok and open it again. For a missing project, check Recently Deleted in your library.\n\nYour projects are stored on this device. Do not uninstall Sepzok or clear its data. If you still need help, email contact@sepzok.com.'
      : 'Force-stop Sepzok in system settings and reopen. If it still fails, reinstall (clears on-device app library).\n\nTo restore: after sign-in, use Settings → Data → Cloud backup, or import a file under Settings → Data → Local data.\n\nExport local data or confirm cloud backup before reinstalling.',
  'help.article.support-restore.body.intl':
    PERSONAL_WEB
      ? 'Close Sepzok and open it again. For a missing project, check Recently Deleted in your library.\n\nYour projects are stored on this device. Do not uninstall Sepzok or clear its data. If you still need help, email contact@sepzok.com.'
      : 'Force-stop and reopen; reinstall if needed (clears on-device library).\n\nRestore from an export file under Settings → Data → Local data (no official cloud backup in this edition).\n\nExport local data before reinstalling.',

  'help.article.support-contact.title': 'Contact us',
  'help.article.support-contact.preview': 'Email, in-app feedback, and status',
  'help.article.support-contact.body.cn':
    'Email contact@sepzok.com for privacy, complaints, refunds, and infringement notices.\n\nIn the app: Settings → Help & feedback; you can attach a run log after you confirm. Progress under My feedback.\n\nWe aim to reply within 15 business days for general mail.',
  'help.article.support-contact.body.intl':
    'Email contact@sepzok.com for privacy, complaints, refunds, and infringement.\n\nIn the app: Settings → Help & feedback; progress under My feedback. Privacy rights requests: https://en.sepzok.com/privacy-rights.en.html.\n\nWe reply within a reasonable time.',

  'help.article.more-look.title': 'Display and themes',
  'help.article.more-look.preview': 'Light and dark, colors, and language',
  'help.article.more-look.body':
    'Settings → Display: light, dark, or follow the system.\n\nSettings → Themes: change Home colors, icons, and bundles.\n\nLanguage is in the Look group in Settings. The change takes effect immediately.',

  'help.article.more-audit.title': 'Audit',
  'help.article.more-audit.preview': 'See outbound requests, or cut the network first',
  'help.article.more-audit.body':
    'Settings → Privacy → Network: see recent outbound requests, or block the network first.\n\nLocal services has its own log of allowed calls, under Settings → Developer options.\n\nEveryday use does not need this. Open it when you are troubleshooting.',

  'help.article.more-developer.title': 'Developer options',
  'help.article.more-developer.preview': 'Session details and debug switches',
  'help.article.more-developer.body':
    'Settings → Developer options → Developer has session details, debug switches, and Create experiments (parallel file edits, background preview jobs, send while making, read-only explore, thinking, show as it writes, 3D games). Those create toggles are not on the Studio plus menu.\n\nCross-app code reference can revoke Studio’s permission to open an app or summarize code.\n\nYou do not need it to make or use apps. Open it when you are troubleshooting.',
}
