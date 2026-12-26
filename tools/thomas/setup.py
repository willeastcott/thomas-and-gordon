"""Thomas's editable collections and the origin of the complete engine."""
train=collection('01   Thomas  •  No. 1')
face=collection('01   Face & expression',train)
boiler=collection('02   Boiler & smokebox',train)
tanks=collection('03   Water tanks & livery',train)
cab=collection('04   Cab & brasswork',train)
bunker=collection('05   Coal bunker',train)
foot=collection('06   Running board & frame',train)
buffer=collection('07   Buffers, lamps & couplings',train)
wheels=collection('08   Driving wheels',train)
rods=collection('09   Coupling rods & brakes',train)
C=train
root=put('THOMAS  |  Move whole engine',None)
root.empty_display_type='CIRCLE'
root.empty_display_size=.6
root['Model']='Thomas the Tank Engine | North Western Railway No. 1'
root['Orientation']='Front is -Y. Rail head at Z = 0.'
