let activePlayer = null;

function claim(player) {
  if (activePlayer && activePlayer !== player) activePlayer.stopForHandoff();
  activePlayer = player;
}

function release(player) {
  if (activePlayer === player) activePlayer = null;
}

function createPlayback(owner) {
  let audio = null;

  function destroy() {
    if (!audio) return;
    audio.destroy();
    audio = null;
    release(owner);
  }

  return {
    load(src, rate = 1) {
      destroy();
      audio = wx.createInnerAudioContext();
      audio.src = src;
      audio.playbackRate = rate;
      return audio;
    },
    play() {
      if (!audio) return false;
      claim(owner);
      audio.play();
      return true;
    },
    pause() { if (audio) audio.pause(); },
    stop() { if (audio) audio.stop(); },
    seek(seconds) { if (audio) audio.seek(seconds); },
    setRate(rate) { if (audio) audio.playbackRate = rate; },
    getAudio() { return audio; },
    destroy,
  };
}

module.exports = { createPlayback };
