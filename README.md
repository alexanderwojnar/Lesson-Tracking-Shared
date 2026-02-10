# Cadet Night Lesson Tracker

Open `cadet-tracker/index.html` in your browser.
If it doesn’t save (some browsers restrict storage for `file://` pages), run `python3 -m http.server` in this folder and open `http://localhost:8000/cadet-tracker/`.

## Night entry (Term 1–4 · Week 1–12)

- Pick **Term** and **Week**
- Set the **Teach lesson list** for each group (comma/newline separated):
  - Recruits
  - Cadets (Basic)
  - Cadets (Complex)
  - NCOs (optional)
- For each cadet:
  - Mark **Attendance**: `Present` or `Away` (with **Away reason**)
  - Lessons shown are counted as completed automatically (unless you **Remove** them)
  - Use **Remove** to take a lesson off their list for that night
  - Add an **Extra lesson** for that cadet (Enter to add)
- Use **Export night CSV** to download the selected Term/Week as a spreadsheet-friendly file

## Roster

- Add new intake with **Rank + Name**
- Toggle **Active** off to hide someone without deleting old records
- Changing **Rank** automatically re-sorts them into Recruit/Cadet/NCO lists
- Cadets have a **Cadet list**: `Basic` or `Complex` (defaults to Basic; `CDT Hughes` starts as Complex)
- Use **Export roster CSV** to download the roster as a spreadsheet-friendly file

## Lessons

- Add/remove lesson codes
- Edit a lesson name directly in the table to rename it (updates teach lists + history)
- Lesson fields accept free-text; any new lesson you type gets added to the list automatically

## Progress

- Shows every person vs every lesson (green = complete, red = incomplete)
- Some lessons require repeats (shown as `×2` or `×3` in the header); cells show completion counts

## Backup

- **Export JSON** regularly (browser storage can be cleared)
- **Import JSON** to restore on another computer/browser

## Updating the built-in roster/lesson list (optional)

If you update the source files in the folder:

1. Convert lessons: `textutil -convert txt "All lessons.rtf" -output "All lessons.txt"`
2. Regenerate seed: `python3 cadet-tracker/tools/build_seed.py`

This only affects fresh installs / after using **Reset to original list**.
