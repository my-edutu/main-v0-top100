import Link from "next/link";
import { DonationForm } from "./form";
import styles from "./form.module.css";

export const metadata = { title: "Donate to Project100" };

export default function DonatePage() {
  return <article className={styles.page}><Link href="/project100/support">← Project100 support</Link>
    <h1>Make a donation</h1><p>Enter your details, then sign in or join a community to review your donation before paying.</p>
    <DonationForm />
  </article>;
}
