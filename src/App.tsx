const { data, error } = authMode === 'login'
  ? await supabase.auth.signInWithPassword({ email, password })
  : await supabase.auth.signUp({ email, password })
