import styles from './AppHeader.module.css';

interface Props {
  title: string;
  description: string;
}

export function AppHeader({ title, description }: Props) {
  return (
    <header className={styles.header}>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.desc}>{description}</p>
    </header>
  );
}
