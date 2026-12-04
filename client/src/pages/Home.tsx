import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { authErrorMessage } from "@/lib/authErrors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useState } from "react";
import { LogIn,UserPlus,ShieldCheck,LockKeyhole,Zap,Eye,EyeOff,ArrowUpRight } from "lucide-react";
import Operations from './Operations';
export default function Home(){ const {user,loading,logout}=useAuth();if(loading)return <div className="loading-screen">Preparing your secure workspace…</div>;return user?<Operations user={user} logout={logout}/>:<LoginPage/>;}
function LoginPage() {
  const [mode,setMode]=useState<"login"|"register">("login");
  const [name,setName]=useState("");
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [rememberMe,setRememberMe]=useState(false);
  const [showPassword,setShowPassword]=useState(false);
  const utils=trpc.useUtils();
  const loginMutation=trpc.auth.login.useMutation({onSuccess:async()=>{toast.success("Welcome back — opening your dashboard");await utils.auth.me.invalidate();},onError:error=>toast.error(authErrorMessage(error))});
  const registerMutation=trpc.auth.register.useMutation({onSuccess:()=>{toast.success("Account requested. An administrator must approve it before you can sign in.");setMode("login");setPassword("");},onError:error=>toast.error(authErrorMessage(error))});
  const busy=loginMutation.isPending||registerMutation.isPending;
  const submit=(event:React.FormEvent<HTMLFormElement>)=>{event.preventDefault();if(mode==="login"){loginMutation.mutate({email,password,rememberMe});}else{registerMutation.mutate({name,email,password,rememberMe});}};
  const switchMode=(next:"login"|"register")=>{setMode(next);setPassword("");loginMutation.reset();registerMutation.reset();};
  return <main className="login-page"><section className="login-visual"><header className="welcome-brand"><div className="brand-mark">N</div><div><strong>Nematollah</strong><span>Enterprise Store Suite</span></div></header><div className="login-visual-copy"><span className="login-kicker">Secure store operations</span><h1>Everything your store needs, <em>in one place.</em></h1><p>Sign in to manage inventory, sales, repairs, customers, suppliers, and team operations from your secure workspace.</p><div className="login-feature-list"><span><ShieldCheck size={17}/> Role-based access control</span><span><LockKeyhole size={17}/> Encrypted password storage</span><span><Zap size={17}/> Fast dashboard access</span></div></div><div className="login-visual-footer"><span>Managed by Mr. Tamer Abdrabou</span><span>© {new Date().getFullYear()} Nematollah</span></div></section><section className="login-panel"><div className="login-card"><div className="login-card-heading"><span className="login-card-icon">{mode==="login"?<LogIn size={20}/>:<UserPlus size={20}/>}</span><span className="login-kicker">Nematollah Store Suite</span><h2>{mode==="login"?"Welcome back":"Request your account"}</h2><p>{mode==="login"?"Sign in to continue to your dashboard.":"Request access. An administrator must approve your account before you can sign in."}</p></div><div className="login-tabs" role="tablist" aria-label="Authentication mode"><button type="button" role="tab" aria-selected={mode==="login"} className={mode==="login"?"active":""} onClick={()=>switchMode("login")}>Sign in</button><button type="button" role="tab" aria-selected={mode==="register"} className={mode==="register"?"active":""} onClick={()=>switchMode("register")}>Create account</button></div><form className="login-form" onSubmit={submit}>{mode==="register"&&<label>Full name<Input value={name} onChange={event=>setName(event.target.value)} placeholder="Mr. Tamer Abdrabou" autoComplete="name" required/></label>}<label>Email address<Input value={email} onChange={event=>setEmail(event.target.value)} placeholder="you@example.com" type="email" autoComplete="email" required/></label><label>Password<div className="password-field"><Input value={password} onChange={event=>setPassword(event.target.value)} placeholder="At least 8 characters" type={showPassword?"text":"password"} autoComplete={mode==="login"?"current-password":"new-password"} minLength={8} required/><button type="button" aria-label={showPassword?"Hide password":"Show password"} onClick={()=>setShowPassword(value=>!value)}>{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></label>{mode==="login"&&<label className="remember-row"><input type="checkbox" checked={rememberMe} onChange={event=>setRememberMe(event.target.checked)}/><span>Remember me</span><small>Keep me signed in for seven days</small></label>}<Button className="login-submit" type="submit" disabled={busy}>{busy?"Please wait…":mode==="login"?"Sign in to dashboard":"Request account approval"}<ArrowUpRight size={17}/></Button></form><p className="login-security-note"><LockKeyhole size={14}/> Passwords are protected with bcrypt and never stored in plain text.</p></div></section></main>;
}

