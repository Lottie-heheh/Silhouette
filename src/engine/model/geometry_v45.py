"""Research geometry layer. ANSUR site-specific empirical shape; no causal HRT coefficients."""
import numpy as np

def ellipse(breadth,depth):
    a,b=np.asarray(breadth)/2,np.asarray(depth)/2
    return np.pi*(3*(a+b)-np.sqrt((3*a+b)*(a+3*b)))

def section(circ,ratio,shape_factor):
    """Equivalent ellipse dimensions at a specified observed perimeter and shape factor."""
    ratio=np.asarray(ratio); d=np.asarray(circ)/(shape_factor*ellipse(ratio,1.))
    return ratio*d,d
