# Security

## Report a problem privately

Please do not open a public issue for a security problem. Use GitHub's private vulnerability reporting on this repository (Security tab, then "Report a vulnerability"). If that is not available, start a private conversation through GitHub Discussions and ask for a private channel. There is no email address for reports.

Say what you found, how to repeat it and what it could do. You will get a reply on GitHub.

## How your AI key is handled

- The page uses your key only to call the AI company you chose. It goes straight from your browser to that company.
- The key is never saved. It lives in the open tab and is gone when you close it. It is not written to local storage.
- The Anthropic library is used in the browser with its `dangerouslyAllowBrowser` flag. That flag exists because a key used in a web page can be seen by anyone who can open that browser's developer tools or run a browser extension. Use a key you can revoke, with a spending limit, and never one from a shared computer.
- The command line tool reads keys from environment variables and does not write them anywhere.

## What stays in your browser

Facts, pasted pages and answers are saved in this browser's local storage, unencrypted, so a shared computer can show them to the next person. Use the Clear all data button at the top of the page to remove them.

## Not covered

FairAnswer is not a security product and gives no legal, financial or regulatory advice.
