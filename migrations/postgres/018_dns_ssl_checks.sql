-- DNS and SSL certificate check types (TZ §1)

ALTER TYPE check_type ADD VALUE IF NOT EXISTS 'dns';
ALTER TYPE check_type ADD VALUE IF NOT EXISTS 'ssl';
