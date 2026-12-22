
const userModel=require("../models/user.model")
const jwt=require("jsonwebtoken")
const emailService=require("../services/email.service")

const tokenBlacklistModel=require("../models/blackList.model")

// app.use(express.json()) //by default cant read req.body data so that

//user register controller ,post: /api/auth/register
async function userRegisterController(req,res){
    const {email,password,name} =req.body

    const isExists=await userModel.findOne({
        email:email
    })
    if(isExists){
        return res.status(422).json({
            message:"User already exists with email",
            status:"failed"
        })
    }
    const user=await userModel.create({
        email,password,name
    })

    const token=jwt.sign({userId:user._id},process.env.JWT_SECRET,{expiresIn:"3d"})

    res.cookie("token",token)
    res.status(201).json({
        user:{
            _id:user._id,
            email:user.email,
            name:user.name
        },
        token
    })
    await emailService.sendRegistrationEmail(user.email,user.name)
}

// user login cotroller ,post: /api/auth/login
async function userLoginController(req,res){
    const {email,password}=req.body

    const user= await userModel.findOne({email}).select("+password")
        // • select: false in your schema keeps the hashed password hidden from normal database queries (for security).
        // • Adding .select("+password") explicitly tells Mongoose to include the password field for that specific login query so user.comparePassword(password) has the stored hash to compare against.
    if(!user){
        return res.status(401).json({
            message:"email or password is invalid"
        })
    }
    const isValidPassword=await user.comparePassword(password)

    if(!isValidPassword){
        return res.status(401).json({
            message:"Password is invalid"
        })
    }
    const token=jwt.sign({userId:user._id},process.env.JWT_SECRET,{expiresIn:"3d"})

    res.cookie("token",token)

    res.status(201).json({
        user:{
            _id:user._id,
            email:user.email,
            name:user.name
        },
        token
    })
}

async function userLogoutController(req,res) {
    const token= req.cookies.token||req.headers.authorization?.split(" ")[1]

    if(!token){
        return res.status(400).json({
            message:""
        })
    }

    res.clearCookie("token");

    await tokenBlacklistModel.create({
        token:token
    })

    res.status(200).json({
        message:"User Logged out successfully"
    })
}

module.exports={
    userRegisterController,
    userLoginController,
    userLogoutController
}