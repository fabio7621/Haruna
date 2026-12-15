import sys,lameenc,wave
with wave.open(sys.argv[1],'rb') as f:
    assert f.getnchannels()==2 and f.getsampwidth()==2
    enc=lameenc.Encoder()
    enc.set_bit_rate(192)
    enc.set_in_sample_rate(f.getframerate())
    enc.set_channels(2)
    enc.set_quality(2)
    with open(sys.argv[2],'wb') as out:
        while data:=f.readframes(48000):
            out.write(enc.encode(data))
        out.write(enc.flush())
