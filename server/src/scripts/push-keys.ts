/**
 * Makes the key pair that phone notifications are signed with, as lines for the env file.
 * Run it once: with new keys, every phone has to connect again.
 */
import * as webpush from 'web-push';

const keys = webpush.generateVAPIDKeys();
// Starts on a new line, in case the env file it is appended to does not end with one.
console.log(`\nVAPID_PUBLIC_KEY=${keys.publicKey}\nVAPID_PRIVATE_KEY=${keys.privateKey}`);
