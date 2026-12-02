/* Account login settings. Fill these from Supabase: Project Settings -> API.
   The "anon public" key is designed to be public: what each person can read or write
   is enforced by row-level security in the database (see supabase/setup.sql).
   Never put the "service_role" key here. Leave blank to run the site without logins. */
window.ID_CONFIG = {
  supabaseUrl: '',
  supabaseAnonKey: ''
};
