"""Puts the code-only sign-in emails on the Supabase project (subject + body), 6-digit codes valid for 15 minutes.
Run by .github/workflows/email-templates.yml (needs the SUPABASE_ACCESS_TOKEN secret), or locally:
  SUPABASE_ACCESS_TOKEN=... python3 supabase/email-templates/apply.py
The access token is a personal token from supabase.com/dashboard/account/tokens; never commit it."""
import json, os, sys, urllib.request
REF = os.environ.get('PROJECT_REF', 'bqfsordkbbfsdnuyqwtd')
TOKEN = os.environ.get('SUPABASE_ACCESS_TOKEN') or sys.exit('Set SUPABASE_ACCESS_TOKEN first.')
here = os.path.dirname(os.path.abspath(__file__))
read = lambda f: open(os.path.join(here, f)).read()
subject = read('subject.txt').strip()
body = {
  'mailer_otp_length': 6,
  'mailer_otp_exp': 900,
  'mailer_subjects_magic_link': subject, 'mailer_templates_magic_link_content': read('magic_link.html'),
  'mailer_subjects_email_change': subject, 'mailer_templates_email_change_content': read('email_change.html'),
  'mailer_subjects_confirmation': subject, 'mailer_templates_confirmation_content': read('confirmation.html'),
}
req = urllib.request.Request(f'https://api.supabase.com/v1/projects/{REF}/config/auth', data=json.dumps(body).encode(), method='PATCH',
                             headers={'Authorization': 'Bearer ' + TOKEN, 'Content-Type': 'application/json'})
with urllib.request.urlopen(req) as r:
  cfg = json.load(r)
print('Email templates updated. Subject:', cfg.get('mailer_subjects_magic_link'), '| code length', cfg.get('mailer_otp_length'), '| expires after', cfg.get('mailer_otp_exp'), 's')
print('Custom SMTP set up:', bool(cfg.get('smtp_host')), '(without it Supabase only emails your own team, a couple of times an hour)')
