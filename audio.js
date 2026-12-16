/* Nonblocking game sound effects.

   const sound = loadSound('select');
   sound.play();
   // or playSound('select');

   Audio is optional: a missing or unavailable sound never delays gameplay. */

const { loadSound, playSound } = (() =>
  {
    const sounds = new Map();
    let context = null;
    let listening = false;
    let unsupported = false;

    async function fetchSound(url)
      {
        const response = await fetch(url);

        if(!response.ok)
          throw new Error('HTTP ' + response.status);

        return await response.arrayBuffer();
      }

    function decodeSound(sound)
      {
        if(context === null || sound.pending === null)
          return;

        const pending = sound.pending;
        const decoder = context;

        sound.pending = null;                                       //  Decode each sound only once.

        pending.then(bytes =>
          {
            if(bytes === null)
                return;

            return decoder.decodeAudioData(bytes).then(buffer =>
              {
                sound.buffer = buffer;
              });
          }).catch(error =>
          {
            console.warn('Unable to decode sound:', sound.url, error);
          });
      }

    function unlockAudio()
      {
        if(unsupported)
          return;

        try
          {
            if(context === null)
              {
                const AudioContextClass = window.AudioContext || window.webkitAudioContext;

                if(!AudioContextClass)
                  {
                    unsupported = true;
                    return;
                  }

                context = new AudioContextClass();
              }
                                                                    //  Request playback permission directly inside the user gesture.
            if(context.state !== 'running' && context.state !== 'closed')
                context.resume().catch(error =>
                  {
                    console.warn('Unable to resume audio:', error);
                  });

            for(const sound of sounds.values())
                decodeSound(sound);
          }
        catch(error)
          {
            console.warn('Unable to initialize audio:', error);
          }
      }

    function registerUnlock()
      {
        if(listening)
          return;
                                                                    //  Keep listening: iOS may interrupt audio after switching apps.
        document.addEventListener('pointerdown', event =>
          {
            if(event.pointerType === 'mouse')
              unlockAudio();
          }, true);
        document.addEventListener('pointerup', unlockAudio, true);
        document.addEventListener('click', unlockAudio, true);
        document.addEventListener('keydown', unlockAudio, true);

        listening = true;
      }

    function loadSound(name, url = 'obj/mp3/' + name + '.mp3')
      {
        if(sounds.has(name))
          return sounds.get(name).handle;

        const sound =
          {
            url: url,
            buffer: null,
            pending: fetchSound(url).catch(error =>
              {
                console.warn('Unable to load sound:', url, error);
                return null;
              }),
            handle: { play: () => playSound(name) }
          };

        sounds.set(name, sound);
        registerUnlock();
        decodeSound(sound);

        return sound.handle;
      }

    function playSound(name)
      {
        const sound = sounds.get(name);

        if(!sound || !sound.buffer || context === null || context.state !== 'running')
          return;

        try
          {
            const source = context.createBufferSource();

            source.buffer = sound.buffer;
            source.connect(context.destination);
            source.onended = () => source.disconnect();
            source.start();
          }
        catch(error)
          {
            console.warn('Unable to play sound:', name, error);
          }
      }

    return { loadSound, playSound };
  })();
