-- Update only the untouched starter defaults; preserve any admin-customized hero copy.
update public.platform_site_settings
set hero_eyebrow='INDEPENDENT MUSIC · CLEAR RIGHTS',
    hero_title='Find your next',
    hero_highlight='record-ready sound.',
    hero_subtitle='Discover original beats and songs, compare usage rights, and license directly from independent creators.',
    accent_color='#2855d9',
    updated_at=now()
where singleton=true
  and hero_eyebrow='THE SOUND OF WHAT''S NEXT'
  and hero_title='Your next sound'
  and hero_highlight='starts here.'
  and hero_subtitle='Discover original beats, connect with creators, and find the sound that moves your next project.'
  and accent_color='#9b7cff';
