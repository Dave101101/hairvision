-- D³ stands for Dave De Developer: correct the watermark text on databases set up earlier.
update public.app_settings
set value = jsonb_set(value, '{text}', to_jsonb(replace(value->>'text', 'Dave the Developer', 'Dave De Developer')))
where key = 'watermark' and value->>'text' like '%Dave the Developer%';
