import { CopyButton } from "../CopyButton";

import "./styles.css";

/** What the library is, how to install it and where it lives. */
export function Intro() {
  return (
    <header className="intro">
      <h1 className="brand">swr-catalyst</h1>
      <p className="tagline">
        Refresh, update and read SWR data from anywhere in your app.
      </p>
      <span className="install">
        <code>npm i swr-catalyst</code>
        <CopyButton text="npm i swr-catalyst" />
      </span>
      <a className="link" href="https://github.com/pedroab0/swr-catalyst">
        GitHub
      </a>
    </header>
  );
}
