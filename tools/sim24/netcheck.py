"""Rebuild netlists in memory and compare. Requires NumPy, no ngspice run."""
from balance import out
import regen, tune, silicon, damping, stability

def check(sub,iterator):
    got=set()
    for args in iterator:
        name=args[0][0]
        assert name not in got,name
        got.add(name)
        assert regen.circuit(*args)==(out/sub/(name+'.cir')).read_text('ascii'),name
    assert got=={p.stem for p in (out/sub).glob('*.cir')},sub
    print(sub,len(got),'exact matches')

def main():
    check('spice',((r,) for r in regen.cases()))
    check('tune',map(tune.model,tune.study()))
    check('switches',map(silicon.prepare,silicon.jobs()))
    check('damping',map(damping.probe,damping.plans()))
    check('stable',map(stability.build,stability.plans()))
    import triplet
    check('triple',map(triplet.build,triplet.cases()))
    import looptest
    check('loom/pulses',map(looptest.build,looptest.cases()))
    import returns,rxstray
    returns.verify();rxstray.verify()

if __name__=='__main__':
    main()
