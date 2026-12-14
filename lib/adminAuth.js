export function isAdminUser(authUser) {
  if (!authUser) return false;
  return (
    authUser.role === 'admin' ||
    authUser.email?.toLowerCase() === 'grizzlein@gmail.com'
  );
}

