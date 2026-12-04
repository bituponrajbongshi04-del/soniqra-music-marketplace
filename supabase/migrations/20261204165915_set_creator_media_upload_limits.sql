update storage.buckets set file_size_limit = 31457280 where id = 'track-previews';
update storage.buckets set file_size_limit = 10485760 where id = 'track-covers';
update storage.buckets set file_size_limit = 52428800, public = false where id = 'track-originals';