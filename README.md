# DeskShift

Personal office time-in / time-out dashboard.

- Shift **11:00 AM–6:00 PM**, **Mon–Sat** (12-hour display)
- **One time in** and **one time out** per calendar day
- **Geofence auto-punch** at Star City Mobile Mall: time in when you arrive (within 100m), time out when you leave
- Early/late minutes count as **compensation**
- Dashboard **calendar** shows each day’s office period
- **Account ID + passcode** cloud sync across phone and PC
- Monthly gross **Rs 50,000**, loan cut **Rs 5,000**, minute-precise pay check

Keep the home tab open (and allow location) for auto punch. Manual buttons remain as backup.

```bash
npm install
cp .env.example .env.local   # add Supabase URL + anon key
npm run dev
```
