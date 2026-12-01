/**
 * =========================================================================
 * HISAB LIFE TRACKER - ENHANCED APPS SCRIPT AUTOMATION SUITE
 * =========================================================================
 * Features:
 *  1. Evening Muhasabah Email: Asks expenses, sins, Qada prayers & pending tasks.
 *  2. Email Reply Auto-Parser: Reply to the email to automatically log into Hisab!
 *  3. Morning Briefing (6:15 AM): Accurate yesterday missed tasks & Deen tracker.
 *  4. Deleted Tasks Filter: Excludes deleted/archived tasks from all alerts.
 *  5. 1-Click Quick Logging Links (doGet): Instant logging directly from email.
 *  6. Live Webhook Receiver (doPost): Connects directly with the Hisab web app.
 *
 * FIXED (Dec 2026):
 *  - The reply reader no longer reads the evening email itself. It used to log the
 *    example template every night (~9:23 PM): a Lie, Qada Asr, 100 Swalath, 1 Hizb,
 *    every pending task as done, and a Clean Day.
 *  - Each message is processed once (remembered by id), replies are read without the
 *    quoted original, and entries use the time you actually replied.
 *  - The reply template no longer pre-fills a sin, a qada or a clean day.
 *  - Swalath / Hizb logged from the app ("Dhikr: Swalath", "Logged Hizb") now count.
 *  - 1-tap email buttons ask you to confirm, so mail safety checks can't log them.
 *  - removeSelfLoggedRows(): run once to delete the wrongly logged rows from RawLogs.
 * =========================================================================
 */

const CONFIG = {
  // Your notification and alert email
  RECIPIENT_EMAIL: "safmuzammil@gmail.com",
  
  // Sheet Tab Names
  DASHBOARD_SHEET: "Dashboard",
  RAWLOGS_SHEET: "RawLogs",
  DEEN_SHEET: "Deen_Tracker",
  
  TIMEZONE: "Asia/Kolkata",
  
  // Web App Deployment URL (used for 1-click email buttons)
  WEBAPP_URL: "https://script.google.com/macros/s/AKfycbxnUQz9WnM2X3tAIL3o2JdZO3u28SBBN5MlD8CF_mQKZ634qzto5AWiawyX7cjmqn00/exec",

  // Minimum Daily Spiritual Targets
  DEEN_TARGETS: {
    SWALATH_MIN: 100,
    HIZB_MIN: 1
  },

  // ADD ANY TASKS YOU HAVE DELETED HERE SO THEY NEVER APPEAR IN EMAILS AGAIN:
  EXCLUDED_TASKS: [
    // Put names of deleted tasks here, e.g.:
    // "Old Gym Task", "Old Quran Target", "Deleted Routine"
    "Expense: Milk", "Read 30 minutes"
  ]
};

// =========================================================================
// HELPER FUNCTIONS: DATE PARSER & TASK MATCHER
// =========================================================================

function parseToDateObj(val) {
  if (!val) return null;
  if (val instanceof Date && !isNaN(val.getTime())) return val;
  if (typeof val === 'number') return new Date(val);
  const str = String(val).trim();
  if (/^\d{10,13}$/.test(str)) return new Date(Number(str));
  const isoStr = str.replace(' ', 'T');
  const d = new Date(isoStr);
  return isNaN(d.getTime()) ? new Date(str) : d;
}

function getCleanTitle(rawTitle) {
  if (!rawTitle) return "";
  let clean = String(rawTitle).trim();
  clean = clean.replace(/^(Completed|Missed|Logged Good|Logged Bad|Expense)(\s*\([^)]*\))?:\s*/i, '');
  if (/^Logged Swalath/i.test(clean)) return "Swalath";
  if (/^Logged Hizb/i.test(clean)) return "Hizb";
  return clean.trim();
}

// What a RawLogs row means for the daily targets: 'swalath', 'hizb', 'expense', 'sin', 'missed' or 'task'.
function classifyRow(cat, act, rawTitle) {
  const c = String(cat).toLowerCase(), a = String(act).toLowerCase(), t = String(rawTitle).toLowerCase();
  if (a === 'missed' || t.startsWith('missed')) return 'missed';
  if (a === 'deen_swalath' || /^(dhikr:\s*)?swalath\b/.test(t) || /^logged swalath/.test(t)) return 'swalath';
  if (a === 'deen_hizb' || t === 'quran hizb' || /^logged hizb/.test(t) || t === 'hizb') return 'hizb';
  if (a === 'expense') return 'expense';
  if (a === 'bad' || t.startsWith('logged bad')) return 'sin';
  if (c.includes('budget')) return 'other';
  return 'task';
}

function isTaskExcluded(taskName, cellRange) {
  if (!taskName) return true;
  const clean = taskName.trim().toLowerCase();
  if (clean === "" || clean === "routine / task") return true;
  if (clean.startsWith("[deleted]") || clean.startsWith("[archived]") || clean.startsWith("[inactive]")) return true;

  // Check against user's excluded list
  if (CONFIG.EXCLUDED_TASKS && CONFIG.EXCLUDED_TASKS.some(t => t.trim().toLowerCase() === clean)) {
    return true;
  }

  // Check if struck-through in the Google Sheet
  if (cellRange && typeof cellRange.getFontLine === "function") {
    if (cellRange.getFontLine() === "line-through") return true;
  }
  return false;
}

// =========================================================================
// 1. EVENING MUHASABAH & ACCOUNTABILITY EMAIL (9:15 PM)
//    Asks daily expenses, sins committed, Qada prayers & pending objectives
// =========================================================================

// =========================================================================
// 1. EVENING MUHASABAH WITH PRE-FILLED 1-TAP REPLY TEMPLATE (9:15 PM)
// =========================================================================

function sendEveningPendingReminder() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const dashSheet = ss.getSheetByName(CONFIG.DASHBOARD_SHEET);
  const rawSheet = ss.getSheetByName(CONFIG.RAWLOGS_SHEET);
  if (!dashSheet || !rawSheet) return;

  const todayStr = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, "yyyy-MM-dd");
  const rawData = rawSheet.getDataRange().getValues();

  let todaySwalath = 0;
  let todayHizb = 0;
  let todayExpenses = 0;
  let todayExpensesCount = 0;
  let todaySinsList = [];
  let todayCompletedTasks = {};

  for (let i = 1; i < rawData.length; i++) {
    const rowDate = parseToDateObj(rawData[i][0]);
    if (!rowDate) continue;
    const dateStr = Utilities.formatDate(rowDate, CONFIG.TIMEZONE, "yyyy-MM-dd");
    if (dateStr === todayStr) {
      const cat = String(rawData[i][1]).toLowerCase();
      const act = String(rawData[i][2]).toLowerCase();
      const rawTitle = String(rawData[i][3]).trim();
      const amt = Number(rawData[i][4]) || 1;
      const clean = getCleanTitle(rawTitle);
      const kind = classifyRow(cat, act, rawTitle);

      if (kind === 'swalath') {
        todaySwalath += amt;
      } else if (kind === 'hizb') {
        todayHizb += amt;
      } else if (kind === 'expense') {
        todayExpenses += amt;
        todayExpensesCount++;
      } else if (kind === 'sin') {
        todaySinsList.push(clean);
      } else if (kind === 'task' && act === 'complete') {
        todayCompletedTasks[clean.toLowerCase()] = (todayCompletedTasks[clean.toLowerCase()] || 0) + amt;
      }
    }
  }

  // Read Dashboard Routines (Skip deleted & excluded tasks)
  const lastRow = Math.max(dashSheet.getLastRow(), 28);
  const numRows = lastRow - 11;
  const routineRange = dashSheet.getRange(12, 5, numRows, 15);
  const data = routineRange.getValues();

  let pendingList = [];
  let pendingTaskNamesForTemplate = [];

  // Check Swalath & Quran Hizb
  if (todaySwalath < CONFIG.DEEN_TARGETS.SWALATH_MIN) {
    pendingList.push(`📿 <b>Swalath</b>: ${todaySwalath}/${CONFIG.DEEN_TARGETS.SWALATH_MIN} (Need ${CONFIG.DEEN_TARGETS.SWALATH_MIN - todaySwalath} more)`);
  }
  if (todayHizb < CONFIG.DEEN_TARGETS.HIZB_MIN) {
    pendingList.push(`📖 <b>Quran Hizb</b>: ${todayHizb}/${CONFIG.DEEN_TARGETS.HIZB_MIN} Hizb remaining`);
  }

  data.forEach((row, idx) => {
    const taskName = String(row[0]).trim();
    const category = String(row[1]).trim();
    const taskType = String(row[2]).trim();
    const minTarget = Number(row[11]) || 1;
    const cellRef = dashSheet.getRange(12 + idx, 5);

    if (isTaskExcluded(taskName, cellRef)) return;
    if (/swalath|hizb/i.test(taskName) || category.toLowerCase() === "bad habit") return;

    const completedAmt = todayCompletedTasks[taskName.toLowerCase()] || Number(row[12]) || 0;

    if (taskType.toLowerCase() === "daily") {
      if (completedAmt < minTarget) {
        pendingList.push(`⏳ <b>${taskName}</b>: Done ${completedAmt}/${minTarget} (Need ${minTarget - completedAmt} more)`);
        pendingTaskNamesForTemplate.push(taskName);
      }
    }
  });

  // Construct the dynamic pre-filled text template
  // Nothing is pre-filled as "done": fill in only what you actually did.
  let templateText = `EXPENSE: 0 | Category | Note\nSIN: none | 0\nQADA: none | 0\n`;
  if (todaySwalath < CONFIG.DEEN_TARGETS.SWALATH_MIN) {
    templateText += `SWALATH: ${CONFIG.DEEN_TARGETS.SWALATH_MIN - todaySwalath}\n`;
  }
  if (todayHizb < CONFIG.DEEN_TARGETS.HIZB_MIN) {
    templateText += `HIZB: 1\n`;
  }
  pendingTaskNamesForTemplate.forEach(tName => {
    templateText += `TASK: ${tName}\n`;
  });
  if (todaySinsList.length === 0) templateText += `CLEAN: NO   (change to YES if you had zero sins today)`;

  // Pre-filled 1-tap mailto URL
  const replySubject = encodeURIComponent(`Daily Muhasabah - ${todayStr}`);
  const replyBody = encodeURIComponent(
    `--- HISAB QUICK LOG (Edit & Send) ---\n` +
    templateText +
    `\n--------------------------------------\n(Delete any lines that do not apply)`
  );
  const mailtoUrl = `mailto:${CONFIG.RECIPIENT_EMAIL}?subject=${replySubject}&body=${replyBody}`;

  // Build the complete email HTML
  let html = `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 620px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06);">
    <!-- Top Header -->
    <div style="background: linear-gradient(135deg, #1e1b4b, #4338ca); padding: 24px 20px; color: #ffffff; text-align: center;">
      <h2 style="margin: 0; font-size: 1.35rem; letter-spacing: 0.5px;">🌙 Daily Muhasabah & Evening Audit</h2>
      <p style="margin: 6px 0 0 0; font-size: 0.85rem; color: #c7d2fe;">${todayStr} • Complete before sleeping & log your day</p>
    </div>

    <div style="padding: 20px;">
      <!-- Daily Scorecard -->
      <table style="width: 100%; border-collapse: separate; border-spacing: 8px; margin-bottom: 16px;">
        <tr>
          <td style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; text-align: center; width: 50%;">
            <div style="font-size: 0.75rem; color: #64748b; font-weight: 700; text-transform: uppercase;">📿 Swalath Today</div>
            <div style="font-size: 1.3rem; font-weight: 800; color: ${todaySwalath >= CONFIG.DEEN_TARGETS.SWALATH_MIN ? '#16a34a' : '#d97706'}; margin-top: 2px;">
              ${todaySwalath} / ${CONFIG.DEEN_TARGETS.SWALATH_MIN}
            </div>
          </td>
          <td style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; text-align: center; width: 50%;">
            <div style="font-size: 0.75rem; color: #64748b; font-weight: 700; text-transform: uppercase;">📖 Quran Hizb</div>
            <div style="font-size: 1.3rem; font-weight: 800; color: ${todayHizb >= CONFIG.DEEN_TARGETS.HIZB_MIN ? '#16a34a' : '#d97706'}; margin-top: 2px;">
              ${todayHizb} / ${CONFIG.DEEN_TARGETS.HIZB_MIN}
            </div>
          </td>
        </tr>
        <tr>
          <td style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; text-align: center;">
            <div style="font-size: 0.75rem; color: #64748b; font-weight: 700; text-transform: uppercase;">💸 Expenses Logged</div>
            <div style="font-size: 1.3rem; font-weight: 800; color: #2563eb; margin-top: 2px;">
              ₹${todayExpenses.toLocaleString()} <span style="font-size: 0.75rem; font-weight: normal; color: #64748b;">(${todayExpensesCount} txns)</span>
            </div>
          </td>
          <td style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; text-align: center;">
            <div style="font-size: 0.75rem; color: #64748b; font-weight: 700; text-transform: uppercase;">🛡️ Sins / Bad Habits</div>
            <div style="font-size: 1.3rem; font-weight: 800; color: ${todaySinsList.length === 0 ? '#16a34a' : '#dc2626'}; margin-top: 2px;">
              ${todaySinsList.length === 0 ? '✨ 0 Sins' : `⚠️ ${todaySinsList.length} Logged`}
            </div>
          </td>
        </tr>
      </table>

      <!-- Pending Tasks Section -->
      ${pendingList.length > 0 ? `
      <div style="background: #fff7ed; border-left: 4px solid #f97316; padding: 14px; border-radius: 8px; margin-bottom: 18px;">
        <h4 style="margin: 0 0 8px 0; color: #c2410c; font-size: 0.95rem;">🎯 Pending Tasks To Complete Soon:</h4>
        <ul style="margin: 0; padding-left: 20px; line-height: 1.7; color: #431407; font-size: 0.9rem;">
          ${pendingList.map(item => `<li>${item}</li>`).join('')}
        </ul>
      </div>` : `
      <div style="background: #f0fdf4; border-left: 4px solid #22c55e; padding: 14px; border-radius: 8px; margin-bottom: 18px; color: #14532d;">
        <b>MashaAllah!</b> All scheduled daily targets and spiritual minimums are fulfilled for today!
      </div>`}

      <!-- 1-TAP AUTO-FILL REPLY BUTTON -->
      <div style="text-align: center; margin: 20px 0;">
        <a href="${mailtoUrl}" style="background: linear-gradient(135deg, #4f46e5, #4338ca); color: #ffffff; text-decoration: none; padding: 14px 24px; border-radius: 12px; font-weight: 800; font-size: 0.95rem; display: block; box-shadow: 0 4px 14px rgba(79, 70, 229, 0.35);">
          📲 Tap Here To Open Pre-Filled Reply in Gmail
        </a>
        <div style="font-size: 0.75rem; color: #64748b; margin-top: 6px;">Automatically opens Gmail with your template and pending tasks filled in!</div>
      </div>

      <!-- Copy-Paste Template Box -->
      <div style="background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 12px; padding: 16px; margin-bottom: 20px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 8px;">
          <h4 style="margin: 0; color: #0f172a; font-size: 0.95rem;">📝 Or Copy-Paste This Template:</h4>
          <span style="font-size: 0.72rem; color: #64748b; font-weight: 600;">Reply to this email</span>
        </div>
        <pre style="background: #ffffff; border: 1px dashed #94a3b8; border-radius: 8px; padding: 12px; font-size: 0.82rem; font-family: monospace; color: #0f172a; line-height: 1.6; overflow-x: auto; margin: 0;">
${templateText}</pre>
        <p style="margin: 8px 0 0 0; font-size: 0.75rem; color: #64748b;">
          <i>💡 Simply change the numbers or delete any lines you didn't do, then hit <b>Send</b>.</i>
        </p>
      </div>

      <!-- 1-Click Instant Action Links -->
      <div style="text-align: center; margin-top: 10px; padding-top: 14px; border-top: 1px solid #e2e8f0;">
        <div style="font-size: 0.78rem; font-weight: 700; color: #64748b; margin-bottom: 10px; text-transform: uppercase;">⚡ 1-Tap Quick Action Buttons</div>
        <div style="display: flex; gap: 8px; justify-content: center; flex-wrap: wrap;">
          <a href="${CONFIG.WEBAPP_URL}?action=quick_log&type=swalath&amt=100" style="background: #4338ca; color: #fff; text-decoration: none; padding: 8px 14px; border-radius: 8px; font-size: 0.82rem; font-weight: bold; display: inline-block; margin: 3px;">📿 +100 Swalath</a>
          <a href="${CONFIG.WEBAPP_URL}?action=quick_log&type=hizb&amt=1" style="background: #059669; color: #fff; text-decoration: none; padding: 8px 14px; border-radius: 8px; font-size: 0.82rem; font-weight: bold; display: inline-block; margin: 3px;">📖 +1 Hizb</a>
          <a href="${CONFIG.WEBAPP_URL}?action=quick_log&type=clean_day" style="background: #16a34a; color: #fff; text-decoration: none; padding: 8px 14px; border-radius: 8px; font-size: 0.82rem; font-weight: bold; display: inline-block; margin: 3px;">✨ Clean Day (0 Sins)</a>
        </div>
      </div>
    </div>

    <!-- Footer -->
    <div style="background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 12px 20px; font-size: 0.75rem; color: #94a3b8; text-align: center;">
      Hisab Life Tracker • Automated Self-Audit Engine
    </div>
  </div>`;

  MailApp.sendEmail({
    to: CONFIG.RECIPIENT_EMAIL,
    subject: `🌙 Daily Muhasabah: ${pendingList.length > 0 ? `${pendingList.length} Pending Tasks` : 'All Done!'} • Expenses & Sins Audit`,
    htmlBody: html
  });
}
// =========================================================================
// 2. AUTOMATIC GMAIL REPLY PROCESSOR (Runs every 10-15 mins)
//    Parses email replies and appends directly to RawLogs!
// =========================================================================

const PROCESSED_KEY = 'HISAB_PROCESSED_MSG_IDS';

// The part of a reply you wrote: stops at the quoted original ("On … wrote:", "> …").
function ownReplyText(body) {
  const lines = String(body || '').split(/\r?\n/);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*On\s.+/i.test(l) && (/wrote:\s*$/i.test(l) || /wrote:\s*$/i.test(lines[i + 1] || ''))) break;
    if (/^\s*-{2,}\s*(Original Message|Forwarded message)/i.test(l)) break;
    if (/^\s*>/.test(l)) continue;
    out.push(l);
  }
  return out.join('\n');
}

function processEmailReplies() {
  const props = PropertiesService.getScriptProperties();
  const stored = props.getProperty(PROCESSED_KEY);
  const threads = GmailApp.search('subject:"Daily Muhasabah" newer_than:3d', 0, 20);

  // First run of this version: remember what's already there, so old replies aren't logged twice.
  if (stored === null) {
    const ids = [];
    threads.forEach(t => t.getMessages().forEach(m => ids.push(m.getId())));
    props.setProperty(PROCESSED_KEY, JSON.stringify(ids.slice(-400)));
    Logger.log(`First run: remembered ${ids.length} existing messages, nothing logged.`);
    return;
  }
  const done = JSON.parse(stored || '[]');
  const doneSet = new Set(done);

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const rawSheet = ss.getSheetByName(CONFIG.RAWLOGS_SHEET);
  if (!rawSheet) return;

  let totalLogged = 0;

  threads.forEach(thread => {
    thread.getMessages().forEach(msg => {
      const msgId = msg.getId();
      if (doneSet.has(msgId)) return;
      doneSet.add(msgId); done.push(msgId);

      // Only your own replies. Never the evening email itself (subject starts with 🌙)
      // or this script's "Successfully Logged" confirmation.
      if (!msg.getFrom().toLowerCase().includes(CONFIG.RECIPIENT_EMAIL.toLowerCase())) return;
      if (/^\s*🌙/.test(msg.getSubject())) return;
      const text = ownReplyText(msg.getPlainBody());
      if (/Automated Self-Audit Engine|Hisab Automation:|Evening Audit|Quick Action Buttons/i.test(text)) return;

      const when = msg.getDate() || new Date();
      const dateStr = Utilities.formatDate(when, CONFIG.TIMEZONE, "yyyy-MM-dd HH:mm:ss");
      let n = 0;
      const nextId = () => String(when.getTime() + (n++));
      const isNone = v => !v || /^(none|no|nil|-|0)$/i.test(String(v).trim());
      let logsAddedThisMsg = [];

      text.split(/\r?\n/).forEach(line => {
        const trimmed = line.trim();
        if (!trimmed) return;

        // EXPENSE: 150 | Food | Lunch
        if (/^EXPENSE:/i.test(trimmed)) {
          const parts = trimmed.substring(8).split('|').map(s => s.trim());
          const amount = parseFloat(parts[0]) || 0;
          const category = parts[1] || "General";
          const desc = parts[2] || category;
          if (amount > 0) {
            rawSheet.appendRow([dateStr, "budget", "expense", `Expense: ${desc}`, amount, nextId(), "expense"]);
            logsAddedThisMsg.push(`Expense: ₹${amount} (${desc})`);
          }
        }
        // SIN: Lie | 1
        else if (/^(SIN|BAD|LIE|LIES):/i.test(trimmed)) {
          const parts = trimmed.replace(/^(SIN|BAD|LIE|LIES):\s*/i, '').split('|').map(s => s.trim());
          const sinName = parts[0];
          const count = parts[1] === undefined ? 1 : (parseInt(parts[1]) || 0);
          if (!isNone(sinName) && count > 0) {
            rawSheet.appendRow([dateStr, "habits", "bad", `Logged Bad: ${sinName}`, count, nextId(), "bad"]);
            logsAddedThisMsg.push(`Sin/Bad Habit: ${sinName} (${count}x)`);
          }
        }
        // QADA: Asr | 1
        else if (/^QADA:/i.test(trimmed)) {
          const parts = trimmed.substring(5).split('|').map(s => s.trim());
          const prayer = parts[0];
          const count = parts[1] === undefined ? 1 : (parseInt(parts[1]) || 0);
          if (!isNone(prayer) && count > 0) {
            rawSheet.appendRow([dateStr, "deen", "deen_qada", `Qada: ${prayer}`, count, nextId(), "qada"]);
            logsAddedThisMsg.push(`Qada Prayer: ${prayer} (${count})`);
          }
        }
        // SWALATH: 200
        else if (/^SWALATH:/i.test(trimmed)) {
          const amt = parseInt(trimmed.substring(8).trim()) || 0;
          if (amt > 0) {
            rawSheet.appendRow([dateStr, "deen", "deen_swalath", "Swalath", amt, nextId(), "daily"]);
            logsAddedThisMsg.push(`Swalath: +${amt}`);
          }
        }
        // HIZB: 1
        else if (/^HIZB:/i.test(trimmed)) {
          const amt = parseFloat(trimmed.substring(5).trim()) || 0;
          if (amt > 0) {
            rawSheet.appendRow([dateStr, "deen", "deen_hizb", "Quran Hizb", amt, nextId(), "daily"]);
            logsAddedThisMsg.push(`Quran Hizb: +${amt}`);
          }
        }
        // TASK: Read Book or DONE: Fajr
        else if (/^(TASK|DONE):/i.test(trimmed)) {
          const title = trimmed.replace(/^(TASK|DONE):\s*/i, '').trim();
          if (!isNone(title)) {
            rawSheet.appendRow([dateStr, "tasks", "complete", `Completed: ${title}`, 1, nextId(), "daily"]);
            logsAddedThisMsg.push(`Task Done: ${title}`);
          }
        }
        // CLEAN: YES
        else if (/^CLEAN:\s*YES\b/i.test(trimmed)) {
          rawSheet.appendRow([dateStr, "habits", "good", "Clean Day: Zero Sins Recorded", 1, nextId(), "daily"]);
          logsAddedThisMsg.push("Clean Day Recorded! 🌟");
        }
      });

      if (logsAddedThisMsg.length > 0) {
        totalLogged += logsAddedThisMsg.length;
        thread.reply(`✅ Hisab Automation: Logged ${logsAddedThisMsg.length} item(s)`, {
          htmlBody: `✅ <b>Hisab Automation: Successfully Logged ${logsAddedThisMsg.length} Items!</b><br><br>` +
                    logsAddedThisMsg.map(l => `• ${l}`).join('<br>') +
                    `<br><br><small>Synced into Google Sheets & Hisab Tracker.</small>`
        });
      }
    });
    thread.markRead();
  });

  props.setProperty(PROCESSED_KEY, JSON.stringify(done.slice(-400)));
  Logger.log(`Finished processing email replies. Logged ${totalLogged} items.`);
}

// =========================================================================
// 3. MORNING MISSED TASKS & SPIRITUAL BRIEFING (6:15 AM)
//    Accurately collects yesterday's missed tasks, expenses & 7-day sins
// =========================================================================

function sendMorningMissedReminder() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const rawSheet = ss.getSheetByName(CONFIG.RAWLOGS_SHEET);
  const dashSheet = ss.getSheetByName(CONFIG.DASHBOARD_SHEET);
  if (!rawSheet || !dashSheet) return;

  const today = new Date();
  const yesterday = new Date(today.getTime() - 86400000);
  const yesterdayStr = Utilities.formatDate(yesterday, CONFIG.TIMEZONE, "yyyy-MM-dd");

  const rawData = rawSheet.getDataRange().getValues();
  const lastRow = Math.max(dashSheet.getLastRow(), 28);
  const routinesData = dashSheet.getRange(12, 5, lastRow - 11, 15).getValues();

  let yesterdayCompletions = { "swalath": 0, "hizb": 0 };
  let yesterdaySpent = 0;
  let yesterdaySins = [];
  let badHabitsLast7Days = {};

  for (let i = 1; i < rawData.length; i++) {
    const dateObj = parseToDateObj(rawData[i][0]);
    if (!dateObj) continue;

    const dateStr = Utilities.formatDate(dateObj, CONFIG.TIMEZONE, "yyyy-MM-dd");
    const rawTitle = String(rawData[i][3]).trim();
    const logAmount = Number(rawData[i][4]) || 1;
    const cat = String(rawData[i][1]).trim().toLowerCase();
    const actType = String(rawData[i][2]).trim().toLowerCase();
    const cleanTitle = getCleanTitle(rawTitle);

    const kind = classifyRow(cat, actType, rawTitle);

    // Aggregate yesterday's activities
    if (dateStr === yesterdayStr) {
      if (kind === 'expense') {
        yesterdaySpent += logAmount;
      } else if (kind === 'sin') {
        yesterdaySins.push(cleanTitle);
      } else if (kind === 'swalath') {
        yesterdayCompletions["swalath"] += logAmount;
      } else if (kind === 'hizb') {
        yesterdayCompletions["hizb"] += logAmount;
      } else if (kind === 'task') {
        yesterdayCompletions[cleanTitle.toLowerCase()] = (yesterdayCompletions[cleanTitle.toLowerCase()] || 0) + logAmount;
      }
    }

    // 7-day bad habit deterrence count
    const diffDays = Math.floor((today.getTime() - dateObj.getTime()) / 86400000);
    if (diffDays >= 0 && diffDays <= 7 && kind === 'sin') {
      badHabitsLast7Days[cleanTitle] = (badHabitsLast7Days[cleanTitle] || 0) + 1;
    }
  }

  let missedYesterday = [];

  // 1. Check Swalath & Quran Hizb for yesterday
  if (yesterdayCompletions["swalath"] < CONFIG.DEEN_TARGETS.SWALATH_MIN) {
    missedYesterday.push(`📿 <b>Swalath</b>: Done ${yesterdayCompletions["swalath"]}/${CONFIG.DEEN_TARGETS.SWALATH_MIN} (Missed ${CONFIG.DEEN_TARGETS.SWALATH_MIN - yesterdayCompletions["swalath"]})`);
  }
  if (yesterdayCompletions["hizb"] < CONFIG.DEEN_TARGETS.HIZB_MIN) {
    missedYesterday.push(`📖 <b>Quran Hizb</b>: Done ${yesterdayCompletions["hizb"]}/${CONFIG.DEEN_TARGETS.HIZB_MIN} Hizb`);
  }

  // 2. Check Daily Routines (Strictly skipping deleted tasks)
  routinesData.forEach((row, idx) => {
    const taskName = String(row[0]).trim();
    const category = String(row[1]).trim();
    const taskType = String(row[2]).trim();
    const minTarget = Number(row[11]) || 1;
    const cellRef = dashSheet.getRange(12 + idx, 5);

    if (isTaskExcluded(taskName, cellRef)) return;
    if (category.toLowerCase() === "bad habit" || taskType.toLowerCase() !== "daily") return;
    if (/swalath|hizb/i.test(taskName)) return;

    const completed = yesterdayCompletions[taskName.toLowerCase()] || 0;
    if (completed < minTarget) {
      missedYesterday.push(`❌ <b>${taskName}</b>: Done ${completed}/${minTarget} (Missed ${minTarget - completed})`);
    }
  });

  let badHabitAlerts = [];
  for (const [habit, count] of Object.entries(badHabitsLast7Days)) {
    badHabitAlerts.push(`⚠️ <b>${habit}</b>: Triggered ${count} time(s) in the last 7 days.`);
  }

  // Build Morning Briefing HTML
  let html = `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 620px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06);">
    <div style="background: linear-gradient(135deg, #0f766e, #0e7490); padding: 22px 20px; color: #ffffff; text-align: center;">
      <h2 style="margin: 0; font-size: 1.35rem;">🌅 6:15 AM Daily Morning Briefing</h2>
      <p style="margin: 4px 0 0 0; font-size: 0.85rem; color: #ccfbf1;">Yesterday's Review (${yesterdayStr}) & Today's Momentum</p>
    </div>

    <div style="padding: 20px;">
      <!-- Yesterday's Snapshot Cards -->
      <table style="width: 100%; border-collapse: separate; border-spacing: 8px; margin-bottom: 16px;">
        <tr>
          <td style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; padding: 12px; text-align: center;">
            <div style="font-size: 0.75rem; color: #166534; font-weight: 700;">Yesterday's Swalath</div>
            <div style="font-size: 1.25rem; font-weight: 800; color: #15803d;">${yesterdayCompletions["swalath"]} / ${CONFIG.DEEN_TARGETS.SWALATH_MIN}</div>
          </td>
          <td style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 10px; padding: 12px; text-align: center;">
            <div style="font-size: 0.75rem; color: #1e40af; font-weight: 700;">Yesterday's Spent</div>
            <div style="font-size: 1.25rem; font-weight: 800; color: #1d4ed8;">₹${yesterdaySpent.toLocaleString()}</div>
          </td>
        </tr>
      </table>

      <!-- Missed Tasks Alert -->
      ${missedYesterday.length > 0 ? `
      <div style="background: #fef2f2; border-left: 4px solid #ef4444; padding: 14px; border-radius: 8px; margin-bottom: 18px;">
        <h4 style="margin: 0 0 6px 0; color: #b91c1c;">Tasks Missed Yesterday (${missedYesterday.length}):</h4>
        <ul style="margin: 0; padding-left: 20px; line-height: 1.7; color: #7f1d1d; font-size: 0.9rem;">
          ${missedYesterday.map(item => `<li>${item}</li>`).join('')}
        </ul>
        <p style="margin: 8px 0 0 0; font-size: 0.78rem; color: #991b1b;">
          <i>💡 Expiate missed items with extra Swalath, Quran recitation, or charity penalty today!</i>
        </p>
      </div>` : `
      <div style="background: #f0fdf4; border-left: 4px solid #22c55e; padding: 14px; border-radius: 8px; margin-bottom: 18px; color: #14532d;">
        <b>Splendid Consistency!</b> You completed 100% of yesterday's minimum scheduled targets.
      </div>`}

      <!-- 7-Day Sins & Bad Habits Deterrence -->
      ${badHabitAlerts.length > 0 ? `
      <div style="background: #fffbeb; border-left: 4px solid #f59e0b; padding: 14px; border-radius: 8px; margin-bottom: 18px;">
        <h4 style="margin: 0 0 6px 0; color: #92400e;">🛡️ 7-Day Bad Habit Vigilance:</h4>
        <ul style="margin: 0; padding-left: 20px; line-height: 1.7; color: #78350f; font-size: 0.88rem;">
          ${badHabitAlerts.map(item => `<li>${item}</li>`).join('')}
        </ul>
      </div>` : `
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; color: #15803d; font-size: 0.85rem;">
        ✨ <b>0 Bad Habits in the Last 7 Days!</b> May Allah maintain your purity and firmness.
      </div>`}
    </div>

    <div style="background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 12px 20px; font-size: 0.75rem; color: #94a3b8; text-align: center;">
      Hisab Life Tracker • Have a productive and blessed day!
    </div>
  </div>`;

  MailApp.sendEmail({
    to: CONFIG.RECIPIENT_EMAIL,
    subject: missedYesterday.length > 0 
      ? `Morning Brief: ${missedYesterday.length} Missed Yesterday • Stay Focused Today!` 
      : `Morning Brief: 100% Targets Met Yesterday! 🌟`,
    htmlBody: html
  });
}

// =========================================================================
// 4. PERIODIC PERFORMANCE REVIEW (WEEKLY / MONTHLY)
// =========================================================================

function sendPeriodicSummaryAndCelebration() {
  const today = new Date();
  const dayOfWeek = today.getDay(); // 0 = Sunday
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  const isWeekend = (dayOfWeek === 0);
  const isMonthEnd = (tomorrow.getDate() === 1);
  const isYearEnd = (today.getMonth() === 11 && today.getDate() === 31);

  if (!isWeekend && !isMonthEnd && !isYearEnd) return;

  const periodName = isYearEnd ? "Yearly" : (isMonthEnd ? "Monthly" : "Weekly");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const rawSheet = ss.getSheetByName(CONFIG.RAWLOGS_SHEET);
  if (!rawSheet) return;

  const rawData = rawSheet.getDataRange().getValues();
  const daysToCheck = isYearEnd ? 365 : (isMonthEnd ? 30 : 7);
  let badHabitCount = 0;
  let totalSpent = 0;

  for (let i = 1; i < rawData.length; i++) {
    const logDate = parseToDateObj(rawData[i][0]);
    if (!logDate) continue;
    const cat = String(rawData[i][1]).toLowerCase();
    const act = String(rawData[i][2]).toLowerCase();
    const amt = Number(rawData[i][4]) || 0;

    const diffDays = Math.floor((today.getTime() - logDate.getTime()) / 86400000);
    if (diffDays >= 0 && diffDays <= daysToCheck) {
      if (cat.includes("bad") || act === 'bad') badHabitCount++;
      if (cat.includes("budget") || act === 'expense') totalSpent += amt;
    }
  }

  let htmlBody = `
  <div style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #b2dfdb; border-radius: 12px; background-color: #f2faf9;">
    <h2 style="color: #004d40; margin-top: 0;">📊 ${periodName} Review & Accountability Summary</h2>
    <p>Breakdown for the past ${daysToCheck} days:</p>
    <p>💸 <b>Total Expenditure:</b> ₹${totalSpent.toLocaleString()}</p>
    <p>🛡️ <b>Sins / Bad Habits Recorded:</b> ${badHabitCount}</p>
    ${badHabitCount === 0 
      ? '<div style="background:#e8f5e9; border:2px solid #4caf50; padding:12px; border-radius:8px; color:#2e7d32; font-weight:bold;">🎉 100% CLEAN RECORD! ZERO bad habits triggered!</div>'
      : '<p style="color:#d97706;">Reflect on past triggers and renew your resolve for the upcoming period.</p>'}
  </div>`;

  MailApp.sendEmail({
    to: CONFIG.RECIPIENT_EMAIL,
    subject: `📊 ${periodName} Accountability Summary (${periodName === 'Weekly' ? 'Sunday Review' : periodName})`,
    htmlBody: htmlBody
  });
}

// =========================================================================
// 5. 1-CLICK INSTANT ACTION HANDLER (doGet)
//    Handles 1-tap links clicked directly from email!
// =========================================================================

// =========================================================================
// 5. 1-CLICK INSTANT ACTION & TWO-WAY APP SYNC (doGet)
// =========================================================================

function doGet(e) {
  const action = e.parameter ? e.parameter.action : "";
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const rawSheet = ss.getSheetByName(CONFIG.RAWLOGS_SHEET);

  // --- TWO-WAY SYNC ENDPOINT (Allows Hisab Web App to pull email entries) ---
  if (action === "pull_email_logs") {
    const since = Number(e.parameter.since) || 0;
    const rawData = rawSheet.getDataRange().getValues();
    const newLogs = [];

    for (let i = 1; i < rawData.length; i++) {
      const rowDate = parseToDateObj(rawData[i][0]);
      if (!rowDate) continue;
      const ts = rowDate.getTime();
      if (ts > since) {
        newLogs.push({
          timestamp: ts,
          category: rawData[i][1],
          actionType: rawData[i][2],
          title: rawData[i][3],
          amount: Number(rawData[i][4]) || 1,
          id: String(rawData[i][5] || ts),
          taskType: rawData[i][6] || ""
        });
      }
    }
    return ContentService.createTextOutput(JSON.stringify(newLogs))
      .setMimeType(ContentService.MimeType.JSON);
  }

  // --- 1-CLICK ACTION LINKS FROM EMAIL ---
  // Opening the link only shows a Confirm button. Mail safety checks open links but never press
  // buttons, so nothing is logged unless you tap it.
  if (action === "quick_log") {
    const type = String(e.parameter.type || '');
    const amt = parseFloat(e.parameter.amt) || 1;
    const label = QUICK_LABELS[type] ? QUICK_LABELS[type](amt) : null;
    if (!label) return ContentService.createTextOutput("Unknown action.");
    const nonce = Utilities.getUuid();
    CacheService.getScriptCache().put('ql_' + nonce, '1', 6 * 3600);
    return HtmlService.createHtmlOutput(`
      <div style="font-family: Arial, sans-serif; text-align: center; padding: 40px 20px;">
        <div id="icon" style="font-size: 3rem; margin-bottom: 10px;">📝</div>
        <h2 id="msg" style="color: #1e1b4b; margin: 0 0 16px 0;">Log ${label}?</h2>
        <button id="go" style="background: #4338ca; color: #fff; border: none; padding: 12px 24px; border-radius: 8px; font-weight: bold; font-size: 1rem; cursor: pointer;">Confirm</button>
        <p id="sub" style="color: #64748b; font-size: 0.85rem; margin-top: 14px;">Nothing is logged until you tap Confirm.</p>
      </div>
      <script>
        document.getElementById('go').onclick = function () {
          this.disabled = true; this.innerText = 'Logging…';
          google.script.run
            .withSuccessHandler(function (m) { document.getElementById('icon').innerText = '✅'; document.getElementById('msg').innerText = m; document.getElementById('go').style.display = 'none'; document.getElementById('sub').innerText = 'Synced into Google Sheets & Hisab App. You can close this tab.'; })
            .withFailureHandler(function (err) { document.getElementById('msg').innerText = 'Could not log: ' + err.message; })
            .confirmQuickLog(${JSON.stringify(type)}, ${amt}, ${JSON.stringify(nonce)});
        };
      </script>
    `).setTitle('Hisab');
  }

  return ContentService.createTextOutput("Hisab Webhook Active.");
}
const QUICK_LABELS = {
  swalath: amt => `+${amt} Swalath`,
  hizb: amt => `+${amt} Quran Hizb`,
  clean_day: () => `a Clean Day (0 sins)`
};

// Called by the Confirm button on the quick-log page. Each page logs at most once.
function confirmQuickLog(type, amt, nonce) {
  const cache = CacheService.getScriptCache();
  if (!nonce || !cache.get('ql_' + nonce)) return 'Already logged (or the link expired).';
  cache.remove('ql_' + nonce);
  amt = parseFloat(amt) || 1;
  const rawSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.RAWLOGS_SHEET);
  const dateStr = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, "yyyy-MM-dd HH:mm:ss");
  const logId = String(Date.now());
  if (type === "swalath") {
    rawSheet.appendRow([dateStr, "deen", "deen_swalath", "Swalath", amt, logId, "daily"]);
    return `📿 MashaAllah! Logged +${amt} Swalath!`;
  } else if (type === "hizb") {
    rawSheet.appendRow([dateStr, "deen", "deen_hizb", "Quran Hizb", amt, logId, "daily"]);
    return `📖 MashaAllah! Logged +${amt} Quran Hizb!`;
  } else if (type === "clean_day") {
    rawSheet.appendRow([dateStr, "habits", "good", "Clean Day: Zero Sins Recorded", 1, logId, "daily"]);
    return `✨ Alhamdulillah! Clean Day with 0 Sins recorded!`;
  }
  return 'Unknown action.';
}

// =========================================================================
// 6. LIVE SYNC WEBHOOK (doPost)
//    Accepts live logs & undo events from the Hisab Web App
// =========================================================================

function doPost(e) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.RAWLOGS_SHEET); 
  
  try {
    const data = JSON.parse(e.postData.contents);
    
    // --- EXACT UNDO BY ID (SEARCH COLUMN F) ---
    if (data.actionType === "undo" && data.id) {
      const idStr = String(data.id).trim();
      const idRange = sheet.getRange(2, 6, Math.max(sheet.getLastRow() - 1, 1), 1);
      const cell = idRange.createTextFinder(idStr).matchEntireCell(true).findNext();
      
      if (cell) {
        sheet.deleteRow(cell.getRow());
        return ContentService.createTextOutput("Deleted successfully");
      } else {
        return ContentService.createTextOutput("ID not found");
      }
    }
    
    // --- APPEND NEW LOG ENTRY ---
    const date = data.timestamp ? new Date(data.timestamp) : new Date();
    const dateStr = Utilities.formatDate(date, CONFIG.TIMEZONE, "yyyy-MM-dd HH:mm:ss");
    
    sheet.appendRow([
      dateStr,
      data.category || "General",
      data.actionType || "",
      data.title || "",
      data.amount != null ? Number(data.amount) : 1,
      data.id ? String(data.id) : String(Date.now()),
      data.taskType || ""
    ]);
    
    return ContentService.createTextOutput("Success");
    
  } catch(err) {
    if (sheet) sheet.appendRow([new Date(), "ERROR", err.toString(), "", "", "", ""]);
    return ContentService.createTextOutput("Error: " + err.toString());
  }
}

// =========================================================================
// 7. MAINTENANCE UTILITY: REMOVE DELETED TASKS FROM DASHBOARD
// =========================================================================

function cleanDeletedTasksFromDashboard() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const dashSheet = ss.getSheetByName(CONFIG.DASHBOARD_SHEET);
  if (!dashSheet) return;

  const lastRow = dashSheet.getLastRow();
  let clearedCount = 0;

  for (let r = 12; r <= lastRow; r++) {
    const cell = dashSheet.getRange(r, 5);
    const taskName = String(cell.getValue()).trim();

    if (CONFIG.EXCLUDED_TASKS.some(t => t.trim().toLowerCase() === taskName.toLowerCase())) {
      dashSheet.getRange(r, 5, 1, 15).clearContent();
      clearedCount++;
      Logger.log(`Cleared deleted task row for: ${taskName}`);
    }
  }
  Logger.log(`Finished cleanup. Cleared ${clearedCount} rows.`);
}

// =========================================================================
// 7b. ONE-TIME CLEANUP: rows the evening email logged by itself
//     Run once from the editor (select removeSelfLoggedRows → Run). It deletes groups of rows
//     written within seconds of each other that contain BOTH a sin and a "Clean Day" —
//     the nightly ~9:23 PM template entries. Check the log for what it removed.
// =========================================================================

function removeSelfLoggedRows() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.RAWLOGS_SHEET);
  const data = sheet.getDataRange().getValues();
  const rows = [];
  for (let i = 1; i < data.length; i++) {
    const d = parseToDateObj(data[i][0]);
    if (d) rows.push({ r: i + 1, t: d.getTime(), act: String(data[i][2]).toLowerCase(), title: String(data[i][3]) });
  }
  rows.sort((a, b) => a.t - b.t);
  const groups = []; let g = [];
  rows.forEach(x => { if (g.length && x.t - g[g.length - 1].t > 15000) { groups.push(g); g = []; } g.push(x); });
  if (g.length) groups.push(g);
  const toDelete = [];
  groups.forEach(grp => {
    if (grp.length < 4) return;
    const sin = grp.some(x => x.act === 'bad'), clean = grp.some(x => /^Clean Day/i.test(x.title));
    if (sin && clean) grp.forEach(x => { if (x.act !== 'missed') toDelete.push(x.r); });
  });
  toDelete.sort((a, b) => b - a).forEach(r => sheet.deleteRow(r));
  Logger.log(`Removed ${toDelete.length} self-logged rows.`);
}

// =========================================================================
// 8. TRIGGER INSTALLER
// =========================================================================

function installAllTriggers() {
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(t => ScriptApp.deleteTrigger(t));

  // Morning Missed & Spiritual Briefing (6:15 AM)
  ScriptApp.newTrigger("sendMorningMissedReminder")
    .timeBased()
    .atHour(6)
    .nearMinute(15)
    .everyDays(1)
    .inTimezone(CONFIG.TIMEZONE)
    .create();

  // Evening Muhasabah & Expenses/Sins Audit (9:15 PM)
  ScriptApp.newTrigger("sendEveningPendingReminder")
    .timeBased()
    .atHour(21)
    .nearMinute(15)
    .everyDays(1)
    .inTimezone(CONFIG.TIMEZONE)
    .create();

  // Automatic Gmail Reply Listener (Every 10 minutes)
  ScriptApp.newTrigger("processEmailReplies")
    .timeBased()
    .everyMinutes(10)
    .create();

  // Periodic Summary (Sunday / Month-End at 10:00 PM)
  ScriptApp.newTrigger("sendPeriodicSummaryAndCelebration")
    .timeBased()
    .atHour(22)
    .nearMinute(0)
    .everyDays(1)
    .inTimezone(CONFIG.TIMEZONE)
    .create();

  Logger.log("✅ All triggers successfully installed!");
}