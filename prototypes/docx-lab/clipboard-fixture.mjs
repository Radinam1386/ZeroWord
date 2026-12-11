export function clipboardFixture(page) {
  return page.addInitScript(() => {
    window.fixtureClipboardEvent = (type, clipboardData) => {
      const event = new ClipboardEvent(type, { clipboardData, bubbles: true, cancelable: true });
      // Firefox ignores the constructor's DataTransfer. Keep the fixture explicit
      // so these probes exercise the handler instead of sending an empty event.
      if (event.clipboardData !== clipboardData) Object.defineProperty(event, 'clipboardData', { value: clipboardData });
      return event;
    };
  });
}
