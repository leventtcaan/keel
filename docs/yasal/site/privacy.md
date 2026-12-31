---
title: Privacy Policy
permalink: /privacy/
---
# Privacy Policy

*Last updated: {{ site.last_updated }}* · [Türkçe]({{ site.baseurl }}/tr/privacy/)

{% assign notice_seconds = site.notice_days | times: 86400 %}{% assign applies_from = site.last_updated | date: "%s" | plus: notice_seconds | date: "%-d %B %Y" %}

**From when it applies.** If you create your account on {{ site.last_updated }} or later, this version applies to you from the start. If
you already had an account, it applies to you from {{ applies_from }}; until then the
[version before it](https://github.com/leventtcaan/keel/blob/89ac4ed2d721113100dfcac64de377c8b080a3e1/docs/yasal/site/privacy.md) does. What this page says
about versions after 1.0.4 is true of them from the day you start using one.

This app is a gym log and calorie tracker. From what you log it makes a weekly update: by fixed rules, it keeps your plan or
changes it. Versions up to 1.0.4 name it the weekly call; they also have an AI coach, and 1.0.3 and 1.0.4 a wall where members
leave lines. Newer versions have neither. This policy covers all of them and says where they differ. It says, in plain
words, what data the app keeps, why, where it goes, how long it stays, and what you can do about it. It is written from
the app's code: every table our server keeps is listed in a data inventory that is checked against the code on every change.

**The short version.** We keep only what the app needs. Your progress photos never leave your phone. We don't ask Apple
for your name or email. We never sell your data and never use what you log for ads. Without a subscription, one ad may show at the
bottom of the screen after you finish a workout: it isn't personalized, and nothing you log goes to the ad company. We don't track
you across other apps or websites.
You can export your data or delete your account in Settings at any time.

## Who is responsible {#controller}

The controller of your data is {{ site.controller_name }}, the developer of this app. Contact: {{ site.contact_email }}.
No data protection officer has been appointed.

## What we keep on our server, and why {#what-we-keep}

### Your account {#data-account}

- **Your Apple user id for this app.** Sign in with Apple gives us a stable id that only this app sees. We ask Apple for no
  name and no email. We keep the id and when the account was made.
- **Your sessions.** When you sign in we issue tokens; the server keeps only a one-way fingerprint (SHA-256) of each
  refresh token, so a copy of our database can't be used to sign in. Sign-in tokens last 15 minutes and are renewed
  with the refresh token; a session ends after 60 days without use, when you sign out, or when you delete your account.
  A session's refresh tokens, a replaced or signed-out one too, are kept until the last of them expires (60 days after the
  session's last renewal), so a stolen copy coming back ends the session; they are deleted the night after.

*Why:* to run your account and keep it safe (contract). *How long:* your Apple user id until you delete your account;
refresh tokens as above, and all of them when you delete your account.

### Your plan before you have an account {#data-plan-preview}

So that you can see your plan before you create an account, the app sends our server your training days, what you train with and
your time zone. If you give the health data consent, it also sends your height, weight, birth year, sex and, if you answered it,
your activity level. They are used only to work out the plan and are not stored. If you create an account, the app sends your
answers again and they are saved to it; the health answers only with your consent.

### Your consents {#data-consents}

Every consent you give or withdraw is a record: which consent, which version of its text, and when. *Why:* to prove what
you agreed to (GDPR Art. 7(1)). *How long:* until you delete your account.

### Your profile {#data-profile}

Your goal, sex, height, birth year, activity level, training experience, program choice, units, training days and usual time,
the day of your weekly update, time zone and, from an earlier version, a budget note. Your plan and the weekly updates are
computed from these. Versions after 1.0.4 ask for your sex, height, birth year and activity level only if you give the health
data consent, during setup or later. If you withdraw that consent in one of those versions, these four are deleted at once, for
good, and the rest of your profile stays. If you withdraw it, or withdrew it before, in version 1.0.4 or earlier, they stay in your
profile until your account is first opened in a newer version, and are deleted then, unless you have given the consent again.
The app no longer asks for foods you avoid; lists kept before were deleted.

*Why:* to work out your plan (contract). *How long:* until you delete your account; for sex, height, birth year and activity level
less if you withdraw the health data consent, as said above.

### Your health data {#data-health}

Health data is a special category under the GDPR (Art. 9). The app keeps it only with your **explicit consent** (the
"health data" consent in onboarding and Settings):

- weigh-ins (typed by you, from Apple Health, or imported from another app), waist measurements;
- if an earlier version sent them: what you concluded from comparing your progress photos (better, same or worse), never the
  photo itself, and the reference look you picked as closest to yours (a level, never a percentage). The app no longer sends
  either;
- a day's steps, from Apple Health if you connect it; versions up to 1.0.4 can also take them from the phone's own motion
  sensor, if you allow Motion & Fitness (the app no longer reads sleep or active energy, and we no longer keep them: any sleep minutes or active energy an
  earlier version of the app sent, with a day's steps or a cardio session, were deleted for good on 3 December 2026);
- your meals and saved recipes, with the calorie and macro ranges estimated when you logged them;
- your plan (phase, daily calorie and step targets), and every weekly update with the data it was made from, so you can see
  why it was made and go back to your plan. Each update also keeps an internal estimate the rules computed from your waist and,
  in earlier versions, the look you picked — an input of the rules, not a measurement. The app never shows it as a number; your
  data export includes it, as each update kept it;
- when you told the app you were sick or in pain, with dates;
- your answers to the questions the app asks about your week (for example about training, appetite or missed sessions);
- the short recap you can add when you come back after a few days without logging: how eating, steps and training compared
  with usual, and whether those days followed your usual plan. What you answer is never sent to an AI provider and never
  counted (see Technical records).

When energy intake looks too low, the app may ask whether your period has stopped. The answer is used for that week's
update only and is **never kept**.

*Why:* to make your weekly updates and show your progress, and to count, in totals across all users and never per person or by
value, whether the weekly updates work (see Technical records) — nothing else. *How long:* until you withdraw the consent or delete
your account, whichever comes first. Withdrawing deletes all of the above for good (a second pass a few minutes later
catches anything that was being saved at that moment); the weekly updates stop until you allow it again.

### Your conversation with the coach {#data-coach}

Only versions up to 1.0.4 have a coach. Newer versions can't write to it, but what you gave it stays on our server as this
section says, and you can delete it and withdraw the AI consent in any version (in newer ones in Settings › Health and
data › AI consent and chat).

What you write to the coach and what it answers (the words it said, or which of the app's own sentences it was), and the
short sentences you asked it to remember about you, in your own words. The coach never remembers anything unless you tell
it to: nothing is added by the model or by us.

*Why:* so the coach can follow a conversation and know what you told it (explicit consent, GDPR Art. 9(2)(a): the
conversation is about your calls, so it needs the health data consent). *How long:* the conversation 30 days, then a nightly
cleanup deletes it, and you can clear it any time; what you asked it to remember until you delete it. Both are deleted at
once if you withdraw the health data consent or the AI consent, or delete your account, and both are in your data export.

### Your training log {#data-training}

Your workouts and sets (move, set type, load, reps, reps in reserve, side, supersets, your notes), your program and its
history, lighter weeks and weeks off applied by a weekly update, your gyms and their equipment, moves you added yourself, your own
cardio if you changed the default (days, minutes, after the weights or on a day off), and the cardio sessions you did
(the day, how long, typed or from Apple Health). It also holds what you told the app about your life that isn't about
your health (travelling, a busy week, a new gym), with dates, and what you picked when you came back after a break (ease
back in, pick up where you left off, or rebuild) with the day of your last log it was for. If you withdraw the health data
consent, it stays; it goes with your account.

*Why:* to keep your training log and work out your next sessions (contract). The training log doesn't count as health data and doesn't need the health data
consent, so withdrawing that consent leaves it in place. Importing past sessions from another app does need it, because
the import can carry body weight; imported sessions then stay in the training log like the rest. *How long:* until you delete your account.

### Your subscription {#data-subscription}

- **Subscription state:** status (trial, active, cancelled…), until when you have access, when it last changed, and which
  RevenueCat events were applied (id, type, time), so none is applied twice; an event's record is deleted 30 days after
  the event, by the nightly cleanup (at most about 31 days). No price, country or payment data.
- **Free weekly updates:** how many of your free weekly updates you have used, and since when you have used a version of the app
  that can show one waiting for a subscription (a count and a date, no content), so the free one can't be used twice, even after
  you delete your health data; kept until you delete your account.
- **Free coach questions:** how many of the few free introductory questions to the coach you asked in an earlier version (a count,
  no content). It is no longer added to; kept until you delete your account.
- **AI coach cost** (versions up to 1.0.4): what the AI coach's model has cost for your account this month and last (money only, no text), so one account cannot use the whole month's budget; older months are removed as a new one starts, and all of it with your account.
- **Daily use** (versions up to 1.0.4): how many coach messages and meal photo analyses you used each day — a count, no content. A day's count
  is kept through the following day, then deleted by a nightly cleanup (at most about three days).

*Why:* to give you what you paid for and keep the daily limits fair (contract). *How long:* the state until you delete your account; event records and daily counts as above.

### Technical records {#data-technical}

- When you delete your account or withdraw the health data consent, a short-lived record (only a random account number,
  which consent, and when) drives a second deletion pass; it is removed after that pass, about 10 minutes later.
- Our server passes "account deleted" messages between its parts through an internal event log, so a deletion survives
  a restart. Each entry holds only the random account number, and is removed as soon as every part has handled it
  (usually within seconds; one that failed is retried, then removed).
- For all users together, one row a month counts what the AI coach cost us (calls, tokens, money), so we can stay within a
  monthly limit. It holds nothing about a person.
- Our server's logs record each request's route, status and timing. They never record your account, what you sent, or any
  health data. The web server in front of it keeps no access log; its error messages can include an IP address. Logs are
  deleted after 14 days.
- From time to time the controller counts, for all users together, how many people started, how soon they got their first
  weekly update, how many were still using the app in their second week and how many saw their plan change. The counts are
  worked out on our own server from the records above: when something was logged and how it arrived, and whether a weekly
  update changed your plan, never what you logged. They are never listed per person, a group of fewer than five people shows
  no figure, and the counts are stored nowhere. There is no analytics service in the app: what the app counts goes only to our own server, as the next two points say. The one ad is described under Who receives data.
- **What you do in the app** (from app version 1.0.2). The app counts, on our own server, what you do from a fixed list: a setup screen opened, the
  plans shown and from where, a purchase started or finished, a workout started or finished, a weigh-in or meal logged and
  how (for example by search or barcode), a food search answered (found, nothing found, failed) and how long it took, a barcode
  found or not, a program read from a document, feedback sent, and a weekly update seen. Versions up to 1.0.4 also count a coach
  message sent and your answer if you tap one under "Did this call help?". Each count carries only its name, a choice from a fixed list, a yes or
  no, a duration, and the app and iOS version. It never carries a weight, a calorie, a food, an exercise, what you searched
  for or anything you typed. Counts are kept with your account for 90 days and deleted with it.
- **How you heard about us, and the steps before sign-in** (from app version 1.0.3). The app may ask how you heard about it, with fixed choices (TikTok, Instagram, YouTube, Reddit, X, App Store search,
  a friend, other); answering is up to you, and the choice is counted as above, with your account, for 90 days. The app also
  counts when you hand a share card to the share sheet (which card, not where it went) and when you send the recap after
  days away (never your answers). Versions 1.0.3 and 1.0.4 also count that the wall showed you a line, that you nodded or left
  one, opened the floor or shared a finish note (never which). Before you sign in there is no account: the welcome screen seen,
  the first tap on Sign in with Apple, each sign-in's result and, in versions up to 1.0.4, the example call opened are only added to a daily total for all users, with the app version. No account, no
  device identifier, no IP address and no time of yours is kept with them, so a total can't be tied to anyone; totals are
  deleted after 90 days.
- **Errors the app catches** (from app version 1.0.2). When something in the app goes wrong, the app sends the error's type, its message and a few
  lines of where in the app's code it happened, the screen it was on, whether the app had to stop, and the app and iOS
  version. Before it is sent, and again on our server, numbers, anything in quotes and any e-mail or web address are
  removed from the message, so what you typed doesn't stay in it. When iOS itself reports that the app crashed or froze
  (Apple's MetricKit, on a later start), the app sends the same kind of report: crash or freeze, when, the kind of failure,
  and the places in the app's code, never anything you logged. Kept with your account for 90 days and deleted with it.
- You can turn both off in Settings › About › Share usage and error reports; what is waiting on the phone is then deleted
  and nothing more is sent. Counts and errors are never sold, never used for ads, and never sent to anyone else.

*Why:* to make deletions reliable, keep the service running and learn whether it works for people (legitimate interest, GDPR Art. 6(1)(f)).
You can object to the app's counts and error reports at any time with the switch above (Art. 21).

### Feedback you send {#data-feedback}

From app version 1.0.2, when you write to us in Settings › About › Send feedback, we keep what you wrote with the app version, the iOS version and
your iPhone's model, which the screen shows you before you send. It is kept with your account and deleted with it, and in any
case after 365 days. We read it to improve the app; there is no reply, as we don't ask for your e-mail. Please leave out
anything you'd rather keep private, such as health details.

*Why:* to read what you tell us about the app (legitimate interest, GDPR Art. 6(1)(f)); sent only when you send it.

### The wall {#data-wall}

Only versions 1.0.3 and 1.0.4 have the wall. Newer versions show you nobody's lines, and you can't leave a line or nod in them. What
you left stays, as this section says, and members on those two versions still see it; you can take it down in newer versions too,
in Settings › Your week › Rest.

In those two versions, while you rest between sets the app can show you one line another member left, and you can leave one of your own. A line
is a sentence and a word chosen from the app's own list: nobody types anything. After a workout you can also share a finish
note, one sentence from the app's list. It goes up only when you tap Share, never by itself. One screen, the floor, lists every
member's line and finish notes.

**What other members see.** The sentence and how many days ago it was left. They never see your name, your account, your workout
(no exercise, day, sets, length or weight) or anything you logged, and we don't ask for a name. Nothing we show them says that
two sentences are the same person's.

**Who sees the nods.** The three lines or notes that got the most nods in a week stand on top of the floor, and every member sees
how many people nodded at each of them, never who. They are shown only while at least five people have something on the floor.
On everything else only its owner is told how many nodded. How many people have a line on the wall is also said only from five up.

**"Don't show me this person".** Choose it on any line or note and you are never shown anything by the member who left it again.
To do that we keep that you hid that account, and when. We don't tell you who it is and we don't tell them. All of theirs goes
from your screen at once, so in a small group someone who hides you could work out which sentences were yours. It is also a report: a
line or note that three different people hid is shown to nobody. It can't be undone in the app; write to
{{ site.contact_email }} if you need it to be.

We keep the line and the finish notes you left and when, what you nodded at and when, and what and whom you hid and when. You can
take your line or a note down at any time and, in those two versions, turn all of it off in Settings; while it is off the app asks our server for none
of it, and what you left stays until you take it down or its time is up.

*Why:* the wall is a part of the app you use, and a line or a note stands only because you left it (contract). *How long:* a line until you
change it or take it down. A finish note for 7 days: after that nobody is shown it, and it is deleted that night. Nods and hidden
lines go with the line or note they are about. Whom you hid, until one of you deletes the account. All of it goes with your
account and is in your data export, where a person you hid is only a date.

### Backups {#data-backups}

Once a day, a copy of the whole database is made and encrypted on our server before it is stored; the server itself
can't read it. Encrypted copies are kept on the server for 7 days and on the controller's own computer, in Turkey, for 14
days, and then deleted. So what you delete, or your whole account, is gone from the backups within 14 days.

A backup is used only to restore the service after a failure. A restore brings the database back as it was when the backup
was made: anything done after it is lost, and an account deleted after it would come back. If that ever happens, delete it
again in Settings, or write to {{ site.contact_email }}.

*Why:* to restore the service after a failure and keep your data safe (legitimate interest, GDPR Art. 6(1)(f); security of
processing, Art. 32). *How long:* 7 days on the server, 14 days on the controller's computer.

### Data that isn't about you {#data-reference}

The food database comes from USDA FoodData Central (public domain) and Open Food Facts (Open Database License). It is a copy on our
own server: what you search for or scan is not sent to either. It holds no data about you.

## On your phone {#on-your-phone}

### Apple Health {#data-apple-health}

If you connect Apple Health (a separate consent, on top of the health data consent), the app reads steps and body weight. At the end of a cardio you timed in the app, it can also read your cardio workouts (when they started and ended, and their kind) to offer the time a watch or another app recorded; iOS asks you for this separately, then. Those workouts are read on your phone only: what you log (minutes and kind) is sent like any cardio you log. It does not read heart data, cycle data, medications, health records or location from Apple Health. If you turn it
on in Settings, it writes your logged workouts and weigh-ins to Apple Health. Withdrawing the Apple Health consent stops
reading; what was already sent to our server stays under the health data consent above, and what was written to Apple
Health stays in Apple Health (you can delete it in the Health app).

Versions after 1.0.4 take steps only from Apple Health. Up to 1.0.4, without Apple Health, the app can count your steps with the
phone's own motion sensor (iOS asks you for Motion & Fitness). It reads only each day's step total, never your movements, routes or location; the totals of the last 7 days go to our server with
your other health data, under the health data consent above. You can turn it off in iOS Settings › Privacy & Security ›
Motion & Fitness.

### Photos and the camera {#data-photos}

- **Progress photos stay on your phone.** They are stored in the app's own folder, never uploaded, and nothing
  about them is sent to us. They are left out of your phone's iCloud and computer backups too, so a new phone starts without them.
  Signing out or deleting your account deletes them from the phone, so save the ones you want first. To know whose they
  are, the phone keeps a one-way fingerprint (SHA-256) of your Apple user id for this app.
- The camera is used for barcodes, progress photos and a photo behind a share sticker; the photo library to pick a progress
  photo, a screenshot of your training program or a photo or video behind a share sticker. The microphone is never used.
- No photo is ever sent to the AI provider: the app no longer analyzes meal photos, and the AI consent doesn't cover photos.
  Files an earlier version wrote to read a meal photo are deleted when you sign out or delete your account.
- **Sharing your progress.** A share sticker is drawn on your phone and leaves it only when you share it: through the
  iPhone share sheet to the app you pick, or with Instagram Story, which hands the sticker and the photo or video you
  chose to the Instagram app on this phone. That handover goes through the iPhone pasteboard and expires after 5 minutes;
  with Handoff on, your other Apple devices can paste it in that time. We send nothing to Instagram or Meta ourselves.

### What else stays on the phone {#data-on-phone}

Before the first question, versions after 1.0.4 ask you to say you are 18 or older. That, and your answers to the setup questions,
wait on the phone while you have no account; the health answers only if you gave the health data consent. They are removed from
there once your account has them, and when you sign out. That you said you are 18 or older is never sent.

To work offline, the app keeps a copy of what you log until it is sent, and keeps your settings and reminders on the
phone: units, consents, reminders (including the sentence you wrote for them), your declared state, walks you
named (a name and a distance you typed, never sent), what the app's widgets show, a trial reminder if you asked for one and,
from an earlier version, progress projections and the result of the eating-pattern check (your answers were never stored). It
also keeps a copy of your program, exercises, your own moves and their setups, gym and training history for training
offline; your Apple Health switches, and the steps of the recent days it sent (up to 28 days),
so a day isn't sent twice; whether you finished setting up and whether your account has met the subscription screen; the
sex in your profile, to draw the muscle map; and the last days you opened the app (never sent), to notice a long gap and
to time reminders.
Your session is kept in the iPhone Keychain, on this device only. Notifications are local: the app has no push service.
Signing out or deleting your account clears all of this from the phone, with one exception: if the eating-pattern check
said projections aren't available, that result stays on the phone, so signing out doesn't reopen them.

If Google asked for your consent to ads, your answer is kept on the phone by Google's software. Signing out doesn't remove it;
deleting the app does.

## Who receives data {#recipients}

- **Apple** — for Sign in with Apple (Apple tells us your app-specific id) and for subscriptions bought through the App
  Store, under Apple's own privacy policy. The app has no map and sends nothing to Apple Maps, and it never reads where your
  phone is.
- **RevenueCat** (RevenueCat, Inc., United States) — handles subscriptions for us. It receives your account's random id (no
  name, no email, no health data) and, from its software in the app, your App Store purchase record, store country and
  currency, device and iOS version, and IP address. It is set up when the plans are shown (after setup, if you gave the health data consent, or when you open them; in versions up to
  1.0.4 every new account sees them after setup), when a weekly update waits for a subscription, and when you restore or manage
  a subscription or redeem a code.
  Transfers from the EU rely on the EU Standard Contractual Clauses in RevenueCat's data processing terms.
- **Contabo** (Contabo GmbH, Germany) — our hosting provider: the server and database run on its hardware. Server
  location: {{ site.server_region }}.
- **OpenAI** (OpenAI Ireland Limited for the European Economic Area and Switzerland; OpenAI, United States) — the AI coach's
  language model, only in versions up to 1.0.4 and only with your separate AI consent — see The AI coach below. Newer versions
  send it nothing.
- **Google** (Google Ireland Limited for the European Economic Area and Switzerland; Google LLC elsewhere): shows that one ad
  through its AdMob software, only if you have no subscription or trial and only after you finish a workout. Google's software then
  receives your IP address (which gives an approximate location), an identifier for this app on your phone, your device and iOS
  version, which ads were shown or tapped, and crash and performance data. We ask for non-personalized ads only, never ask for
  permission to track you, and have turned off its collection of your phone's location. We don't give Google your account, your
  weight, your food, your workouts or anything from Apple Health. In the European Economic Area, the United Kingdom and Switzerland
  Google first asks for your consent, and if you say no, no ad is shown. You can change your answer at any time in Settings › About ›
  Ad choices.

Nobody else receives your data. We don't use analytics or crash-reporting services: the app's own counts and
error reports go only to our server (see Technical records).

## The AI coach {#ai}

Weekly updates are made by fixed rules, not by AI. Only versions up to 1.0.4 have the AI coach; newer ones have none and send
nothing to an AI provider. The rest of this section is about those earlier versions. The AI coach uses a language model from **OpenAI** to answer, in words, what
you write to it, and to prepare entries you can save.

**What it is for.** To answer your questions about your calls, your plan, your training and your food, and to turn what you
tell it (a meal, a weigh-in, sets, cardio, today's swap of a move, something to remember) into a card. The coach explains; it
never makes or changes a call: every number it says is checked on our server against the numbers the rules and your logs
gave, and words that fail the check are not shown (the app's own sentence is shown instead). It never saves anything itself:
an entry is saved only when you tap Save on its card, the same way as when you log it by hand.

**What OpenAI receives**, only what a message needs, and only the kinds of data the AI consent names:

- what you write to the coach, and the last few messages of the conversation;
- this week's call with the rules and the numbers they read, how this week's plan went (done of planned), your goal, training
  experience and training days;
- what you asked the coach to remember;
- when a question needs them: your progress (the weekly trend weight and its change over the last week, and how many tracked
  lifts got stronger), today's training plan (moves, sets, reps, reps in reserve and swap options), today's food from your meal
  log (calorie and protein targets, what was eaten and what is left), and the recent sets of one move from your workout log;
- the names of foods it looks up in our food database (never their nutrition values);
- a meal you describe in words, and what you tell it you ate, weighed, lifted or ran, so it can prepare an entry for your meal
  log, weight log or workout log.

Never your photos (progress or meal), your name or email, your account or Apple user id, or anything straight from Apple
Health. Requests carry no account number, and we ask OpenAI not to store them for later use (the API's "store" setting is off).
Calories and macros on a meal card come from our food database, never from the model.

*Why:* to answer you and prepare what you log (your **explicit consent**, GDPR Art. 9(2)(a) and Art. 6(1)(a); it is the
separate AI consent, on top of the health data consent, and it names the provider and each kind of data above). Without it, or
after you withdraw it, nothing is sent and the coach answers in the app's own words from the rules.

**Who processes it, and where.** OpenAI processes this data for us as our processor, under its Data Processing Addendum,
which is part of its terms for the API. Data of people in the European Economic Area or Switzerland is processed by OpenAI
Ireland Limited; where OpenAI transfers it outside those countries (for example to OpenAI in the United States), it does so
under the EU Standard Contractual Clauses or an adequacy decision of the European Commission. Data of people in the United
Kingdom is processed by OpenAI OpCo, LLC (United States) under the same clauses with the UK Addendum.

**How long.** OpenAI's API terms: it doesn't train its models on what it receives through its API, and it keeps abuse
monitoring logs for up to 30 days, unless the law requires longer or longer is needed to protect its services or others from
harm. We have not asked for zero data retention. On our server, the conversation is kept 30 days and what you asked the coach to
remember until you delete it (see Your conversation with the coach).

**Withdrawing.** You can withdraw the AI consent at any time in Settings. Nothing more is sent to OpenAI, and your conversation
and what you asked the coach to remember are deleted. A change of provider, or a new kind of data, needs your consent again.

## How the weekly update is made {#automated-calls}

Once a week the app makes a weekly update — keep your plan, change calories or steps, lighten training, and so on — from your logs by
fixed rules. An update says why: the reason and what it read from your week (versions up to 1.0.4 show it under "Why this call").
Until the next update you can use the new plan or keep your current one; a change made for your safety can't be turned down. The
app can also say it has no update yet when the data isn't enough.

## Your rights {#rights}

- **Access and portability:** Settings › Export my data gives you your data as one file.
- **Erasure:** Settings › Delete account deletes your account and all its data from our server, and clears the phone. It
  also asks Apple to end Sign in with Apple for this app (you confirm with Apple once more); if that step can't be done,
  you can end it yourself: Settings › your name › Sign in with Apple › this app › Delete (support.apple.com/102571).
  Deleting the account doesn't cancel an App Store subscription: cancel it in Settings › Subscriptions on your iPhone.
- **Withdraw consent** at any time in Settings, without affecting what was done before.
- **Rectification, restriction, objection:** most data you can edit in the app; for anything else write to
  {{ site.contact_email }}.
- **Complaint:** you can complain to the data protection authority where you live.

## Age {#age}

The app is for adults: you must be 18 or older to use it. Versions after 1.0.4 ask you to say so before the first question, and in
every version setup doesn't go on with a birth year that may be under 18.

## Security {#security}

Data travels encrypted (HTTPS), and backups are encrypted before they are stored. Tokens on the phone are kept in the Keychain; refresh tokens on the server only as
fingerprints. Health data never appears in logs or error reports.

## Changes {#changes}

If this policy changes, the new version is posted here with a new date. If a change needs a new consent, the app asks for it.
